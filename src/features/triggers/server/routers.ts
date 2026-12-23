import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { FREE_SCHEDULE_LIMIT } from "@/config/constants";
import {
  persistNodeSecret,
  readNodeSecretSafe,
} from "@/features/credentials/lib/node-secret";
import { asRecord } from "@/features/executions/lib/record";
import { readGithubEvents } from "@/features/triggers/components/github-trigger/events";
import { readGitlabEvents } from "@/features/triggers/components/gitlab-trigger/events";
import {
  FEED_INTERVALS,
  normalizeFeedAddress,
  toFeedRule,
} from "@/features/triggers/components/rss-trigger/config";
import {
  readSchedule,
  type ScheduleInput,
  scheduleInputSchema,
} from "@/features/triggers/components/schedule-trigger/schema";
import {
  getShopifySecretProblem,
  readShopifyTopics,
} from "@/features/triggers/components/shopify-trigger/topics";
import {
  MAX_WATCHED_WORKFLOWS,
  readWatchedWorkflows,
} from "@/features/triggers/components/workflow-failed-trigger/config";
import { fetchFeed } from "@/features/triggers/lib/feed/fetch-feed";
import { FeedError } from "@/features/triggers/lib/feed/parse-feed";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import { readSample } from "@/features/triggers/lib/sample";
import { reloadSchedules } from "@/features/triggers/lib/scheduler";
import { createTriggerSecret } from "@/features/triggers/lib/webhook-access";
import { idSchema } from "@/features/workflows/server/graph";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import type { PolarUser } from "@/lib/polar-customer";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { createFeedBaseline, readFeedState } from "./feed-check";
import {
  assertScheduleLimit,
  countActiveSchedules,
  createScheduleLimit,
} from "./schedule-limit";
import {
  connectTelegram,
  disconnectTelegram,
  getTelegramConnection,
} from "./telegram-connection";
import { updateTrigger } from "./update-trigger";

const nodeInput = { workflowId: idSchema, nodeId: idSchema };

const LINKED_TYPES = [
  NodeType.WEBHOOK_TRIGGER,
  NodeType.GITHUB_TRIGGER,
  NodeType.GITLAB_TRIGGER,
  NodeType.TYPEFORM_TRIGGER,
];

const REPOSITORY_TYPES = [NodeType.GITHUB_TRIGGER, NodeType.GITLAB_TRIGGER];

const PREVIEW_ITEMS = 5;
const MAX_LISTED_WORKFLOWS = 500;

const allowFeedRead = createRateLimiter(20);
const allowTelegramCall = createRateLimiter(20);

const slowDown = (
  limiter: ReturnType<typeof createRateLimiter>,
  key: string,
) => {
  if (limiter(key).allowed) return;
  throw new TRPCError({
    code: "TOO_MANY_REQUESTS",
    message: "Too many tries in a row. Wait a minute and try again.",
  });
};

const readFeed = async (feedUrl: string, userId: string) => {
  const address = normalizeFeedAddress(feedUrl);
  if (!address) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Enter a web address, such as https://example.com/feed",
    });
  }
  slowDown(allowFeedRead, userId);
  try {
    const fetched = await fetchFeed(address, { findOnPage: true });
    if (fetched) return fetched;
    throw new FeedError("This website answered without a feed.");
  } catch (error) {
    if (!(error instanceof FeedError)) throw error;
    throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
  }
};

type SaveSchedule = {
  workflowId: string;
  nodeId: string;
  user: PolarUser;
  type: NodeType;
  schedule: ScheduleInput;
  extraChanges?: Record<string, unknown>;
};

const storeSchedule = async ({
  workflowId,
  nodeId,
  user,
  type,
  schedule,
  extraChanges,
}: SaveSchedule) => {
  const { active } = schedule;
  const activatedAt = new Date().toISOString();
  let isTurningOn = active;
  const getLimit = createScheduleLimit(user);
  if (
    active &&
    (await countActiveSchedules(prisma, user.id)) >= FREE_SCHEDULE_LIMIT
  ) {
    await getLimit();
  }
  const data = await updateTrigger(
    { workflowId, nodeId, userId: user.id, types: [type] },
    (current) => {
      const previous = readSchedule(current.schedule);
      isTurningOn = active && !previous?.active;
      const activeSince = previous?.active
        ? (previous.activeSince ?? previous.activatedAt)
        : activatedAt;
      return {
        changes: {
          ...extraChanges,
          schedule: {
            ...schedule,
            activatedAt,
            ...(active && { activeSince }),
          },
        },
      };
    },
    async (tx) => {
      if (isTurningOn) await assertScheduleLimit(tx, user.id, getLimit);
    },
  );
  reloadSchedules();
  return data;
};

export const triggersRouter = createTRPCRouter({
  getLink: protectedProcedure
    .input(z.object({ ...nodeInput, rotate: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const data = await updateTrigger(
        { ...input, userId: ctx.auth.user.id, types: LINKED_TYPES },
        (current) => {
          if (!input.rotate && readNodeSecretSafe(current.secret)) return null;
          return {
            changes: {
              secret: persistNodeSecret(createTriggerSecret()),
              connectedAt: undefined,
            },
          };
        },
      );
      return {
        secret: readNodeSecretSafe(data.secret),
        sample: readSample(data.sample),
        connectedAt:
          typeof data.connectedAt === "string" ? data.connectedAt : null,
      };
    }),
  getLastEvent: protectedProcedure
    .input(z.object(nodeInput))
    .query(async ({ ctx, input }) => {
      const node = await prisma.node.findFirst({
        where: {
          id: input.nodeId,
          workflowId: input.workflowId,
          type: { in: [...LINKED_TYPES, NodeType.SHOPIFY_TRIGGER] },
          workflow: { userId: ctx.auth.user.id },
        },
        select: { data: true },
      });
      const data = asRecord(node?.data);
      return {
        sample: readSample(data.sample),
        connectedAt:
          typeof data.connectedAt === "string" ? data.connectedAt : null,
      };
    }),
  saveRepositoryEvents: protectedProcedure
    .input(
      z.object({
        ...nodeInput,
        events: z
          .array(z.string().max(50))
          .min(1, "Choose at least one event")
          .max(20),
        onlyNew: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const node = await prisma.node.findFirst({
        where: { id: input.nodeId, workflow: { userId: ctx.auth.user.id } },
        select: { type: true },
      });
      const events =
        node?.type === NodeType.GITLAB_TRIGGER
          ? readGitlabEvents(input.events)
          : readGithubEvents(input.events);
      await updateTrigger(
        { ...input, userId: ctx.auth.user.id, types: REPOSITORY_TYPES },
        () => ({ changes: { events, onlyNew: input.onlyNew } }),
      );
      return { events, onlyNew: input.onlyNew };
    }),
  saveShopify: protectedProcedure
    .input(
      z.object({
        ...nodeInput,
        secret: z.string().trim().max(200).optional(),
        events: z
          .array(z.string().max(50))
          .min(1, "Choose at least one event")
          .max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { secret } = input;
      const problem = secret ? getShopifySecretProblem(secret) : null;
      if (problem) {
        throw new TRPCError({ code: "BAD_REQUEST", message: problem });
      }
      const events = readShopifyTopics(input.events);
      const data = await updateTrigger(
        {
          ...input,
          userId: ctx.auth.user.id,
          types: [NodeType.SHOPIFY_TRIGGER],
        },
        (current) => {
          const previous = readNodeSecretSafe(current.secret);
          return {
            changes: {
              events,
              ...(secret && {
                secret: persistNodeSecret(secret),
                connectedAt:
                  secret === previous ? current.connectedAt : undefined,
              }),
            },
          };
        },
      );
      return {
        events,
        hasSecret: readNodeSecretSafe(data.secret) !== "",
        connectedAt:
          typeof data.connectedAt === "string" ? data.connectedAt : undefined,
      };
    }),
  saveSchedule: protectedProcedure
    .input(z.object({ ...nodeInput, schedule: scheduleInputSchema }))
    .mutation(async ({ ctx, input }) => {
      const data = await storeSchedule({
        ...input,
        user: ctx.auth.user,
        type: NodeType.SCHEDULE_TRIGGER,
      });
      return { schedule: data.schedule };
    }),
  previewFeed: protectedProcedure
    .input(z.object({ feedUrl: z.string().max(2_000) }))
    .mutation(async ({ ctx, input }) => {
      const { feed, address } = await readFeed(input.feedUrl, ctx.auth.user.id);
      return {
        address,
        title: feed.title,
        items: feed.items
          .slice(0, PREVIEW_ITEMS)
          .map(({ key, title, link, date }) => ({ key, title, link, date })),
      };
    }),
  saveFeed: protectedProcedure
    .input(
      z.object({
        ...nodeInput,
        feedUrl: z.string().max(2_000),
        interval: z.union(FEED_INTERVALS.map((value) => z.literal(value))),
        active: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { workflowId, nodeId, active } = input;
      const { user } = ctx.auth;
      const node = await prisma.node.findFirst({
        where: {
          id: nodeId,
          workflowId,
          type: NodeType.RSS_TRIGGER,
          workflow: { userId: user.id },
        },
        select: { data: true },
      });
      const saved = asRecord(node?.data);
      const isSameFeed = saved.feedUrl === normalizeFeedAddress(input.feedUrl);
      const isRunning =
        isSameFeed &&
        readFeedState(saved.feedState) !== null &&
        readSchedule(saved.schedule)?.active === true;
      const fetched =
        (active && !isRunning) || !isSameFeed
          ? await readFeed(input.feedUrl, user.id)
          : null;

      const data = await storeSchedule({
        workflowId,
        nodeId,
        user,
        type: NodeType.RSS_TRIGGER,
        schedule: {
          rule: toFeedRule(input.interval),
          timezone: "UTC",
          active,
        },
        extraChanges: fetched
          ? {
              feedUrl: fetched.address,
              ...createFeedBaseline(fetched.feed, fetched.version),
            }
          : {},
      });
      return {
        feedUrl: data.feedUrl,
        feedTitle: data.feedTitle,
        feedCheck: data.feedCheck,
        schedule: data.schedule,
        sample: readSample(data.sample) ?? undefined,
      };
    }),
  getTelegram: protectedProcedure
    .input(z.object(nodeInput))
    .query(({ ctx, input }) =>
      getTelegramConnection({ ...input, userId: ctx.auth.user.id }),
    ),
  connectTelegram: protectedProcedure
    .input(
      z.object({
        ...nodeInput,
        credentialId: idSchema,
        takeOver: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) => {
      slowDown(allowTelegramCall, ctx.auth.user.id);
      return connectTelegram({ ...input, userId: ctx.auth.user.id });
    }),
  disconnectTelegram: protectedProcedure
    .input(z.object(nodeInput))
    .mutation(({ ctx, input }) => {
      slowDown(allowTelegramCall, ctx.auth.user.id);
      return disconnectTelegram({ ...input, userId: ctx.auth.user.id });
    }),
  getOtherWorkflows: protectedProcedure
    .input(z.object({ workflowId: idSchema }))
    .query(({ ctx, input }) =>
      prisma.workflow.findMany({
        where: { userId: ctx.auth.user.id, id: { not: input.workflowId } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
        take: MAX_LISTED_WORKFLOWS,
      }),
    ),
  saveWatchedWorkflows: protectedProcedure
    .input(
      z.object({
        ...nodeInput,
        workflowIds: z.array(idSchema).max(MAX_WATCHED_WORKFLOWS),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const workflowIds = readWatchedWorkflows(input.workflowIds);
      await updateTrigger(
        {
          ...input,
          userId: ctx.auth.user.id,
          types: [NodeType.WORKFLOW_FAILED_TRIGGER],
        },
        () => ({ changes: { workflowIds } }),
      );
      return { workflowIds };
    }),
});

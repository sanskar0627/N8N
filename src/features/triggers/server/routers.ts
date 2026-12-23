import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { FREE_SCHEDULE_LIMIT } from "@/config/constants";
import {
  persistNodeSecret,
  readNodeSecretSafe,
} from "@/features/credentials/lib/node-secret";
import { asRecord } from "@/features/executions/lib/record";
import { GITHUB_EVENT_IDS } from "@/features/triggers/components/github-trigger/events";
import { scheduleInputSchema } from "@/features/triggers/components/schedule-trigger/schema";
import { readSample } from "@/features/triggers/lib/sample";
import { reloadSchedules } from "@/features/triggers/lib/scheduler";
import { createTriggerSecret } from "@/features/triggers/lib/webhook-access";
import { idSchema } from "@/features/workflows/server/graph";
import { lockWorkflow } from "@/features/workflows/server/save-graph";
import type { Prisma } from "@/generated/prisma/client";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import {
  assertScheduleLimit,
  countActiveSchedules,
  createScheduleLimit,
} from "./schedule-limit";

const nodeInput = { workflowId: idSchema, nodeId: idSchema };

const LINKED_TYPES = [NodeType.WEBHOOK_TRIGGER, NodeType.GITHUB_TRIGGER];

type NodeRef = {
  workflowId: string;
  nodeId: string;
  userId: string;
  types: NodeType[];
};

const updateTrigger = <T extends Record<string, unknown>>(
  { workflowId, nodeId, userId, types }: NodeRef,
  getChanges: (data: Record<string, unknown>) => { changes: T } | null,
  afterUpdate?: (tx: Prisma.TransactionClient) => Promise<void>,
) =>
  prisma.$transaction(async (tx) => {
    await lockWorkflow(tx, workflowId, userId);
    const node = await tx.node.findFirst({
      where: { id: nodeId, workflowId, type: { in: types } },
      select: { data: true },
    });
    if (!node) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Save the workflow first, then set up this trigger.",
      });
    }

    const data = asRecord(node.data);
    const update = getChanges(data);
    if (!update) return data;

    const next = JSON.parse(JSON.stringify({ ...data, ...update.changes }));
    await tx.node.update({ where: { id: nodeId }, data: { data: next } });
    await afterUpdate?.(tx);
    return next as Record<string, unknown>;
  });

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
          type: { in: LINKED_TYPES },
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
  saveGithubEvents: protectedProcedure
    .input(
      z.object({
        ...nodeInput,
        events: z
          .array(z.enum(GITHUB_EVENT_IDS))
          .min(1, "Choose at least one event"),
        onlyNew: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const events = GITHUB_EVENT_IDS.filter((id) => input.events.includes(id));
      await updateTrigger(
        {
          ...input,
          userId: ctx.auth.user.id,
          types: [NodeType.GITHUB_TRIGGER],
        },
        () => ({ changes: { events, onlyNew: input.onlyNew } }),
      );
      return { events, onlyNew: input.onlyNew };
    }),
  saveSchedule: protectedProcedure
    .input(z.object({ ...nodeInput, schedule: scheduleInputSchema }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.auth.user.id;
      const schedule = {
        ...input.schedule,
        activatedAt: new Date().toISOString(),
      };
      const getLimit = createScheduleLimit(ctx.auth.user);
      if (
        schedule.active &&
        (await countActiveSchedules(prisma, userId)) >= FREE_SCHEDULE_LIMIT
      ) {
        await getLimit();
      }
      await updateTrigger(
        { ...input, userId, types: [NodeType.SCHEDULE_TRIGGER] },
        () => ({ changes: { schedule } }),
        async (tx) => {
          if (schedule.active) await assertScheduleLimit(tx, userId, getLimit);
        },
      );
      reloadSchedules();
      return { schedule };
    }),
});

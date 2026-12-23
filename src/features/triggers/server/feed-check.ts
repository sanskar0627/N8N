import { asRecord } from "@/features/executions/lib/record";
import { startTriggeredWorkflow } from "@/features/executions/lib/start-workflow";
import {
  MAX_ITEMS_PER_CHECK,
  readFeedSchedule,
} from "@/features/triggers/components/rss-trigger/config";
import {
  type FeedVersion,
  fetchFeed,
} from "@/features/triggers/lib/feed/fetch-feed";
import {
  buildRssData,
  type Feed,
  FeedError,
  type FeedItem,
} from "@/features/triggers/lib/feed/parse-feed";
import { recordReceivedEvent } from "@/features/triggers/lib/received-event";
import { buildSample } from "@/features/triggers/lib/sample";
import {
  type DueRun,
  isScheduledSlot,
} from "@/features/triggers/lib/schedule-planner";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { isSchedulePaused } from "./paused-schedules";

const NEWEST_ITEMS = 100;
const MAX_OLDER_KEYS = 200;

export type FeedState = FeedVersion & { seen: string[] };

export const readFeedState = (value: unknown): FeedState | null => {
  const { seen, etag, lastModified } = asRecord(value);
  if (!Array.isArray(seen)) return null;
  return {
    seen: seen.filter((key): key is string => typeof key === "string"),
    ...(typeof etag === "string" ? { etag } : {}),
    ...(typeof lastModified === "string" ? { lastModified } : {}),
  };
};

export const createFeedBaseline = (feed: Feed, version: FeedVersion) => {
  const now = new Date();
  const [latest] = feed.items;
  return {
    feedState: { ...version, seen: feed.items.map(({ key }) => key) },
    feedCheck: { checkedAt: now.toISOString() },
    feedTitle: feed.title,
    sample: latest
      ? buildSample(buildRssData(latest, feed.title), now)
      : undefined,
  };
};

export const pickNewItems = (
  items: readonly FeedItem[],
  seen: ReadonlySet<string>,
) =>
  items
    .slice(0, NEWEST_ITEMS)
    .filter(({ key }) => !seen.has(key))
    .reverse();

export const getFeedEventId = (nodeId: string, key: string) =>
  `rss-${nodeId}-${key}`;

const claimSlot = async (nodeId: string, workflowId: string, slot: number) =>
  (await prisma.$executeRaw`
    WITH locked AS (
      SELECT "id" FROM "Workflow" WHERE "id" = ${workflowId} FOR NO KEY UPDATE
    )
    UPDATE "Node" node
    SET "data" = node."data" || jsonb_build_object('feedSlot', ${slot}::bigint)
    FROM locked
    WHERE node."id" = ${nodeId}
      AND node."workflowId" = locked."id"
      AND COALESCE((node."data"->>'feedSlot')::bigint, 0) < ${slot}::bigint
  `) === 1;

type FeedNode = { id: string; workflowId: string; activatedAt: string };

const savePatch = async (
  { id, workflowId, activatedAt }: FeedNode,
  patch: Record<string, unknown>,
) =>
  (await prisma.$executeRaw`
    WITH locked AS (
      SELECT "id" FROM "Workflow" WHERE "id" = ${workflowId} FOR NO KEY UPDATE
    )
    UPDATE "Node" node
    SET "data" = node."data" || ${JSON.stringify(patch)}::jsonb
    FROM locked
    WHERE node."id" = ${id}
      AND node."workflowId" = locked."id"
      AND node."data"->'schedule'->>'activatedAt' = ${activatedAt}
  `) === 1;

const findStartedKeys = async (nodeId: string, items: FeedItem[]) => {
  const runs = await prisma.execution.findMany({
    where: {
      inngestEventId: {
        in: items.map(({ key }) => getFeedEventId(nodeId, key)),
      },
    },
    select: { inngestEventId: true },
  });
  return new Set(runs.map(({ inngestEventId }) => inngestEventId));
};

const runNewItems = async (
  node: FeedNode,
  feed: Feed,
  version: FeedVersion,
  previous: FeedState,
) => {
  const isNew = pickNewItems(feed.items, new Set(previous.seen));
  const started = await findStartedKeys(node.id, isNew);
  const waiting = isNew.filter(
    ({ key }) => !started.has(getFeedEventId(node.id, key)),
  );
  const chosen = waiting.slice(0, MAX_ITEMS_PER_CHECK);
  const notDone = new Set(waiting.map(({ key }) => key));

  const getPatch = () => {
    const current = feed.items
      .map(({ key }) => key)
      .filter((key) => !notDone.has(key));
    const known = new Set(current);
    const older = previous.seen.filter((key) => !known.has(key));
    return {
      feedState: {
        ...(notDone.size === 0 ? version : {}),
        seen: [...current, ...older.slice(0, MAX_OLDER_KEYS)],
      },
      feedCheck: { checkedAt: new Date().toISOString() },
      feedTitle: feed.title,
    };
  };

  if (!(await savePatch(node, getPatch()))) return 0;

  let count = 0;
  for (const item of chosen) {
    const data = buildRssData(item, feed.title);
    const { duplicate, run } = await startTriggeredWorkflow(node.workflowId, {
      initialData: data,
      eventId: getFeedEventId(node.id, item.key),
      startNodeId: node.id,
    });
    notDone.delete(item.key);
    const isCurrent = await savePatch(node, getPatch());
    if (!duplicate) {
      count++;
      await recordReceivedEvent({
        workflowId: node.workflowId,
        nodeId: node.id,
        data,
      });
      await run();
    }
    if (!isCurrent) break;
  }
  return count;
};

export const runFeedSlot = async ({ nodeId, slot }: DueRun) => {
  const found = await prisma.node.findFirst({
    where: { id: nodeId, type: NodeType.RSS_TRIGGER },
    select: {
      workflowId: true,
      data: true,
      workflow: {
        select: {
          user: {
            select: { id: true, email: true, name: true, emailVerified: true },
          },
        },
      },
    },
  });
  const data = asRecord(found?.data);
  const schedule = readFeedSchedule(data.schedule);
  const { feedUrl } = data;
  if (
    !found ||
    !schedule ||
    typeof feedUrl !== "string" ||
    !isScheduledSlot(data.schedule, slot)
  ) {
    return "changed";
  }
  if (await isSchedulePaused(found.workflow.user, nodeId)) return "paused";
  if (!(await claimSlot(nodeId, found.workflowId, slot))) return "duplicate";

  const node: FeedNode = {
    id: nodeId,
    workflowId: found.workflowId,
    activatedAt: schedule.activatedAt,
  };
  const previous = readFeedState(data.feedState);
  try {
    const fetched = await fetchFeed(feedUrl, {
      version: previous
        ? { etag: previous.etag, lastModified: previous.lastModified }
        : {},
    });
    if (!fetched) {
      await savePatch(node, {
        feedCheck: { checkedAt: new Date().toISOString() },
      });
      return "nothing new";
    }
    if (!previous) {
      await savePatch(node, createFeedBaseline(fetched.feed, fetched.version));
      return "started";
    }
    const count = await runNewItems(
      node,
      fetched.feed,
      fetched.version,
      previous,
    );
    return count > 0 ? "ran" : "nothing new";
  } catch (error) {
    if (!(error instanceof FeedError)) throw error;
    await savePatch(node, {
      feedCheck: {
        checkedAt: new Date().toISOString(),
        problem: error.message,
      },
    });
    return "failed";
  }
};

import { readGithubEvents } from "@/features/triggers/components/github-trigger/events";
import { readGitlabEvents } from "@/features/triggers/components/gitlab-trigger/events";
import {
  normalizeFeedAddress,
  readFeedInterval,
} from "@/features/triggers/components/rss-trigger/config";
import {
  readSchedule,
  scheduleInputSchema,
} from "@/features/triggers/components/schedule-trigger/schema";
import { readShopifyTopics } from "@/features/triggers/components/shopify-trigger/topics";
import { readWatchedWorkflows } from "@/features/triggers/components/workflow-failed-trigger/config";
import { isTimedTrigger } from "@/features/triggers/lib/timed-triggers";
import { NodeType } from "@/generated/prisma/enums";

const SERVER_FIELDS: Partial<Record<string, string[]>> = {
  [NodeType.WEBHOOK_TRIGGER]: ["sample"],
  [NodeType.SCHEDULE_TRIGGER]: ["schedule"],
  [NodeType.GITHUB_TRIGGER]: ["sample", "connectedAt", "events", "onlyNew"],
  [NodeType.GITLAB_TRIGGER]: ["sample", "connectedAt", "events", "onlyNew"],
  [NodeType.SHOPIFY_TRIGGER]: ["sample", "connectedAt", "events"],
  [NodeType.TYPEFORM_TRIGGER]: ["sample", "connectedAt"],
  [NodeType.TELEGRAM_TRIGGER]: [
    "sample",
    "connectedAt",
    "botId",
    "botUsername",
    "credentialId",
  ],
  [NodeType.RSS_TRIGGER]: [
    "sample",
    "schedule",
    "feedUrl",
    "feedTitle",
    "feedState",
    "feedSlot",
    "feedCheck",
  ],
  [NodeType.WORKFLOW_FAILED_TRIGGER]: ["sample", "workflowIds"],
};

export const INTERNAL_FIELDS = ["feedState", "feedSlot"];

const EVENT_READERS: Partial<Record<string, (value: unknown) => string[]>> = {
  [NodeType.GITHUB_TRIGGER]: readGithubEvents,
  [NodeType.GITLAB_TRIGGER]: readGitlabEvents,
  [NodeType.SHOPIFY_TRIGGER]: readShopifyTopics,
};

const readNewSchedule = (type: string, value: unknown) => {
  const schedule = scheduleInputSchema.safeParse(value).data;
  const isAllowed =
    schedule &&
    (type === NodeType.SCHEDULE_TRIGGER ||
      readFeedInterval(schedule.rule) !== null);
  return isAllowed
    ? { ...schedule, activatedAt: new Date().toISOString() }
    : undefined;
};

export const mergeTriggerData = (
  type: string,
  data: Record<string, unknown>,
  stored: Record<string, unknown> | null,
): Record<string, unknown> => {
  const merged = { ...data };
  const fields = SERVER_FIELDS[type];
  if (!fields) return merged;

  for (const field of fields) {
    delete merged[field];
    if (stored?.[field] !== undefined) merged[field] = stored[field];
  }
  if (stored) return merged;

  if (isTimedTrigger(type)) {
    const schedule = readNewSchedule(type, data.schedule);
    if (schedule) merged.schedule = schedule;
  }
  if (type === NodeType.RSS_TRIGGER && typeof data.feedUrl === "string") {
    const address = normalizeFeedAddress(data.feedUrl);
    if (address) merged.feedUrl = address;
  }
  const readEvents = EVENT_READERS[type];
  if (readEvents && data.events !== undefined) {
    merged.events = readEvents(data.events);
  }
  if (fields.includes("onlyNew") && data.onlyNew === false) {
    merged.onlyNew = false;
  }
  if (
    type === NodeType.TELEGRAM_TRIGGER &&
    typeof data.credentialId === "string"
  ) {
    merged.credentialId = data.credentialId;
  }
  if (type === NodeType.WORKFLOW_FAILED_TRIGGER) {
    const workflowIds = readWatchedWorkflows(data.workflowIds);
    if (workflowIds.length > 0) merged.workflowIds = workflowIds;
  }
  return merged;
};

const NOT_COPIED = [
  ...INTERNAL_FIELDS,
  "sample",
  "connectedAt",
  "botId",
  "botUsername",
  "feedCheck",
  "feedTitle",
  "workflowIds",
];

export const copyTriggerData = (
  type: string,
  data: Record<string, unknown>,
): Record<string, unknown> => {
  if (!SERVER_FIELDS[type]) return data;
  const copy = Object.fromEntries(
    Object.entries(data).filter(([field]) => !NOT_COPIED.includes(field)),
  );
  const schedule = readSchedule(copy.schedule);
  return schedule
    ? { ...copy, schedule: { ...schedule, active: false } }
    : copy;
};

export const isActiveSchedule = (node: { type: string; data: unknown }) =>
  isTimedTrigger(node.type) &&
  readSchedule((node.data as Record<string, unknown> | null)?.schedule)
    ?.active === true;

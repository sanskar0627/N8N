import { readGithubEvents } from "@/features/triggers/components/github-trigger/events";
import {
  readSchedule,
  scheduleInputSchema,
} from "@/features/triggers/components/schedule-trigger/schema";
import { NodeType } from "@/generated/prisma/enums";

const SERVER_FIELDS: Partial<Record<string, string[]>> = {
  [NodeType.WEBHOOK_TRIGGER]: ["sample"],
  [NodeType.SCHEDULE_TRIGGER]: ["schedule"],
  [NodeType.GITHUB_TRIGGER]: ["sample", "connectedAt", "events", "onlyNew"],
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

  if (type === NodeType.SCHEDULE_TRIGGER) {
    const schedule = scheduleInputSchema.safeParse(data.schedule).data;
    if (schedule) {
      merged.schedule = { ...schedule, activatedAt: new Date().toISOString() };
    }
  }
  if (type === NodeType.GITHUB_TRIGGER && data.events !== undefined) {
    merged.events = readGithubEvents(data.events);
  }
  if (type === NodeType.GITHUB_TRIGGER && data.onlyNew === false) {
    merged.onlyNew = false;
  }
  return merged;
};

export const copyTriggerData = (
  type: string,
  data: Record<string, unknown>,
): Record<string, unknown> => {
  if (!SERVER_FIELDS[type]) return data;
  const { sample: _sample, connectedAt: _connectedAt, ...copy } = data;
  const schedule = readSchedule(copy.schedule);
  return schedule
    ? { ...copy, schedule: { ...schedule, active: false } }
    : copy;
};

export const isActiveSchedule = (node: { type: string; data: unknown }) =>
  node.type === NodeType.SCHEDULE_TRIGGER &&
  readSchedule((node.data as Record<string, unknown> | null)?.schedule)
    ?.active === true;

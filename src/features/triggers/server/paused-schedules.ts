import { FREE_SCHEDULE_LIMIT } from "@/config/constants";
import { asRecord } from "@/features/executions/lib/record";
import { readSchedule } from "@/features/triggers/components/schedule-trigger/schema";
import { TIMED_TRIGGER_TYPES } from "@/features/triggers/lib/timed-triggers";
import prisma from "@/lib/db";
import { isConfirmedFree, type PolarUser } from "@/lib/polar-customer";

export const findSchedulesOverFreeLimit = async (userId: string) => {
  const nodes = await prisma.node.findMany({
    where: {
      type: { in: TIMED_TRIGGER_TYPES },
      data: { path: ["schedule", "active"], equals: true },
      workflow: { userId },
    },
    select: { id: true, workflowId: true, data: true },
  });

  return nodes
    .flatMap(({ id, workflowId, data }) => {
      const schedule = readSchedule(asRecord(data).schedule);
      if (!schedule) return [];
      const turnedOnAt = Date.parse(
        schedule.activeSince ?? schedule.activatedAt,
      );
      return [{ nodeId: id, workflowId, turnedOnAt }];
    })
    .sort(
      (a, b) => a.turnedOnAt - b.turnedOnAt || (a.nodeId < b.nodeId ? -1 : 1),
    )
    .slice(FREE_SCHEDULE_LIMIT)
    .map(({ nodeId, workflowId }) => ({ nodeId, workflowId }));
};

export const findPausedSchedules = async (user: PolarUser) => {
  const extra = await findSchedulesOverFreeLimit(user.id);
  return extra.length > 0 && (await isConfirmedFree(user)) ? extra : [];
};

export const isSchedulePaused = async (user: PolarUser, nodeId: string) => {
  const extra = await findSchedulesOverFreeLimit(user.id);
  return (
    extra.some((schedule) => schedule.nodeId === nodeId) &&
    isConfirmedFree(user, { background: true })
  );
};

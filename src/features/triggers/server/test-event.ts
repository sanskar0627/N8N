import { TRPCError } from "@trpc/server";
import { asRecord } from "@/features/executions/lib/record";
import { getTriggerVariableName } from "@/features/executions/lib/variable-name";
import { EVENT_TRIGGER_TYPES } from "@/features/executions/lib/workflow-plan";
import { readSchedule } from "@/features/triggers/components/schedule-trigger/schema";
import { buildScheduleData } from "@/features/triggers/components/schedule-trigger/utils";
import { readSample } from "@/features/triggers/lib/sample";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { getExampleEvent, isExampleEvent } from "./example-events";

type LastRun = { startedAt: Date; event: unknown };

const findLastRun = async (workflowId: string, variable: string) => {
  const [last] = await prisma.$queryRaw<LastRun[]>`
    SELECT recent."startedAt", recent."output"->${variable} AS "event"
    FROM (
      SELECT "startedAt", "output" FROM "Execution"
      WHERE "workflowId" = ${workflowId} AND "status" <> 'RUNNING'
      ORDER BY "startedAt" DESC
      LIMIT 20
    ) recent
    WHERE jsonb_typeof(recent."output"->${variable}) = 'object'
    ORDER BY recent."startedAt" DESC
    LIMIT 1
  `;
  return last;
};

export const getTestEvent = async (
  workflowId: string,
  nodeId: string,
): Promise<{
  data: Record<string, unknown>;
  source: "last" | "example";
}> => {
  const node = await prisma.node.findFirst({
    where: { id: nodeId, workflowId },
    select: { type: true, data: true },
  });
  const variable = getTriggerVariableName(node?.type);
  if (!node || !variable || !EVENT_TRIGGER_TYPES.includes(node.type)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Choose a trigger to try, then run again.",
    });
  }

  const nodeData = asRecord(node.data);
  if (node.type === NodeType.SCHEDULE_TRIGGER) {
    const timezone = readSchedule(nodeData.schedule)?.timezone ?? "UTC";
    return { data: buildScheduleData(Date.now(), timezone), source: "example" };
  }

  const sample = readSample(nodeData.sample);
  const lastRun = await findLastRun(workflowId, variable);
  const isRealEvent =
    lastRun && !isExampleEvent(node.type, { [variable]: lastRun.event });
  const last = isRealEvent ? lastRun : undefined;
  if (last && (!sample || last.startedAt.toISOString() > sample.receivedAt)) {
    return { data: { [variable]: last.event }, source: "last" };
  }
  if (sample?.data[variable]) return { data: sample.data, source: "last" };
  return { data: getExampleEvent(node.type, nodeData), source: "example" };
};

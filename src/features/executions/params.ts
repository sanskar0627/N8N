import { parseAsString, parseAsStringLiteral } from "nuqs/server";
import { ExecutionStatus } from "@/generated/prisma/enums";
import { listParams } from "@/hooks/list-params";

export const EXECUTION_STATUS_FILTERS = [
  ExecutionStatus.RUNNING,
  ExecutionStatus.SUCCESS,
  ExecutionStatus.FAILED,
] as const;

export const executionsParams = {
  ...listParams,
  workflowId: parseAsString
    .withDefault("")
    .withOptions({ clearOnDefault: true }),
  status: parseAsStringLiteral(EXECUTION_STATUS_FILTERS).withOptions({
    clearOnDefault: true,
  }),
};

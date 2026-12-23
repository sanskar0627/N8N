import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { loadWithoutAbandoned } from "@/features/executions/lib/execution-store";
import { redactExecutionOutput } from "@/features/executions/lib/redact-execution-output";
import {
  getStepResults,
  orderWrittenValues,
  withoutFailedSteps,
} from "@/features/executions/lib/step-results";
import { EXECUTION_STATUS_FILTERS } from "@/features/executions/params";
import { ExecutionStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { listInput } from "@/lib/list-input";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { listRuns } from "./list-runs";

const findRun = async (id: string, userId: string) => {
  const workflow = {
    userId,
    executions: { some: { id, status: { not: ExecutionStatus.RUNNING } } },
  };
  const [execution, owner, nodes, connections] = await Promise.all([
    prisma.execution.findFirst({
      where: { id, workflow: { userId } },
      omit: { errorStack: true },
    }),
    prisma.workflow.findFirst({
      where: { userId, executions: { some: { id } } },
      select: { id: true, name: true, updatedAt: true },
    }),
    prisma.node.findMany({
      where: { workflow },
      select: { id: true, type: true, data: true },
    }),
    prisma.connection.findMany({
      where: { workflow },
      select: { fromNodeId: true, toNodeId: true },
    }),
  ]);
  if (!execution || !owner) return null;
  return {
    execution: { ...execution, workflow: { id: owner.id, name: owner.name } },
    graph:
      execution.status === ExecutionStatus.RUNNING
        ? null
        : { updatedAt: owner.updatedAt, nodes, connections },
  };
};

export const executionsRouter = createTRPCRouter({
  getOne: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const run = await loadWithoutAbandoned(() =>
        findRun(input.id, ctx.auth.user.id),
      );

      if (!run) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Run not found",
        });
      }

      const { execution, graph } = run;
      const isWorkflowChanged = graph
        ? graph.updatedAt > execution.startedAt
        : false;

      return {
        ...execution,
        output: orderWrittenValues(
          withoutFailedSteps(
            redactExecutionOutput(execution.output),
            execution.status,
          ),
          graph?.nodes ?? [],
        ),
        isWorkflowChanged,
        steps: graph
          ? getStepResults(graph.nodes, graph.connections, {
              status: execution.status,
              output: execution.output,
              isWorkflowChanged,
            })
          : [],
        errorStack: null as string | null,
      };
    }),

  getMany: protectedProcedure
    .input(
      z.object({
        ...listInput,
        workflowId: z.string().min(1).optional(),
        status: z.enum(EXECUTION_STATUS_FILTERS).nullish(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { items, totalCount } = await loadWithoutAbandoned(() =>
        listRuns({ ...input, userId: ctx.auth.user.id }),
      );
      const totalPages = Math.ceil(totalCount / input.pageSize);

      return {
        items,
        page: input.page,
        pageSize: input.pageSize,
        totalCount,
        totalPages,
        hasNextPage: input.page < totalPages,
        hasPreviousPage: input.page > 1,
      };
    }),
});

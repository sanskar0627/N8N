import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { reapAbandonedExecutions } from "@/features/executions/lib/execution-store";
import { redactExecutionOutput } from "@/features/executions/lib/redact-execution-output";
import {
  getStepResults,
  orderWrittenValues,
} from "@/features/executions/lib/step-results";
import { EXECUTION_STATUS_FILTERS } from "@/features/executions/params";
import prisma from "@/lib/db";
import { containsText, listInput } from "@/lib/list-input";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";

const executionListSelect = {
  id: true,
  status: true,
  startedAt: true,
  completedAt: true,
  error: true,
  workflowId: true,
  workflow: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

export const executionsRouter = createTRPCRouter({
  getOne: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      await reapAbandonedExecutions();

      const execution = await prisma.execution.findFirst({
        where: {
          id: input.id,
          workflow: { userId: ctx.auth.user.id },
        },
        select: {
          ...executionListSelect,
          inngestEventId: true,
          output: true,
        },
      });

      if (!execution) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Run not found",
        });
      }

      const graph =
        execution.status === "RUNNING"
          ? null
          : await prisma.workflow.findUnique({
              where: { id: execution.workflowId },
              select: {
                updatedAt: true,
                nodes: { select: { id: true, type: true, data: true } },
                connection: { select: { fromNodeId: true, toNodeId: true } },
              },
            });
      const isWorkflowChanged = graph
        ? graph.updatedAt > execution.startedAt
        : false;

      return {
        ...execution,
        output: orderWrittenValues(
          redactExecutionOutput(execution.output),
          graph?.nodes ?? [],
        ),
        isWorkflowChanged,
        steps: graph
          ? getStepResults(graph.nodes, graph.connection, {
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
      await reapAbandonedExecutions();

      const where = {
        status: input.status ?? undefined,
        workflow: {
          userId: ctx.auth.user.id,
          ...(input.workflowId ? { id: input.workflowId } : {}),
          ...(input.search
            ? {
                name: containsText(input.search),
              }
            : {}),
        },
      };

      const [items, totalCount] = await Promise.all([
        prisma.execution.findMany({
          where,
          select: executionListSelect,
          orderBy: [{ startedAt: "desc" }, { id: "desc" }],
          skip: (input.page - 1) * input.pageSize,
          take: input.pageSize,
        }),
        prisma.execution.count({ where }),
      ]);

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

import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { reapAbandonedExecutions } from "@/features/executions/lib/execution-store";
import { redactExecutionOutput } from "@/features/executions/lib/redact-execution-output";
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
          message: "Execution not found",
        });
      }

      return {
        ...execution,
        output: redactExecutionOutput(execution.output),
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

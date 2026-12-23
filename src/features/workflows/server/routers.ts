import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import type { Edge, Node } from "@xyflow/react";
import { after } from "next/server";
import { z } from "zod";
import {
  persistNodeSecret,
  readNodeSecret,
} from "@/features/credentials/lib/node-secret";
import {
  savedHeaderInputSchema,
  toHeaderValue,
} from "@/features/executions/components/http-request/saved-header";
import { loadWithoutAbandoned } from "@/features/executions/lib/execution-store";
import { loadWorkflowGraph } from "@/features/executions/lib/load-graph";
import { redactExecutionOutput } from "@/features/executions/lib/redact-execution-output";
import { startWorkflow } from "@/features/executions/lib/start-workflow";
import { executeNodeForTest } from "@/features/executions/lib/test-executor";
import { WorkflowValidationError } from "@/features/executions/lib/workflow-error";
import {
  stripeEventTypesSchema,
  stripeWebhookSecretSchema,
} from "@/features/triggers/components/stripe-trigger/schema";
import { createScheduleLimit } from "@/features/triggers/server/schedule-limit";
import { releaseTelegramTriggers } from "@/features/triggers/server/telegram-connection";
import { getTestEvent } from "@/features/triggers/server/test-event";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { containsText, listInput } from "@/lib/list-input";
import { isInternalMessage, notFoundAs } from "@/trpc/errors";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { DEFAULT_WORKFLOW_NAME } from "../lib/workflow-name";
import { findWorkflowTemplate } from "../templates";
import {
  createPlaceholder,
  createWorkflow,
  prepareCopy,
  prepareTemplate,
} from "./create-workflow";
import {
  asRecord,
  edgesSchema,
  idSchema,
  nodesSchema,
  toClientNodeData,
  workflowNameSchema,
} from "./graph";
import { listWorkflows } from "./list-workflows";
import {
  lockWorkflow,
  saveWorkflowGraph,
  WORKFLOW_NOT_FOUND,
} from "./save-graph";
import { removeRequestHeader, saveRequestHeader } from "./saved-header";
import {
  exportAllWorkflows,
  exportWorkflow,
  prepareImport,
} from "./workflow-file";

export const workflowsRouter = createTRPCRouter({
  create: protectedProcedure.mutation(({ ctx }) =>
    createWorkflow(ctx.auth.user, () => ({
      name: DEFAULT_WORKFLOW_NAME,
      nodes: createPlaceholder(),
      edges: [],
    })),
  ),
  createFromTemplate: protectedProcedure
    .input(z.object({ templateId: z.string().min(1).max(100) }))
    .mutation(({ ctx, input }) => {
      const template = findWorkflowTemplate(input.templateId);
      if (!template) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This template is no longer available. Pick another one.",
        });
      }
      return createWorkflow(
        ctx.auth.user,
        prepareTemplate(ctx.auth.user.id, template),
      );
    }),
  duplicate: protectedProcedure
    .input(z.object({ id: idSchema }))
    .mutation(({ ctx, input }) =>
      createWorkflow(ctx.auth.user, prepareCopy(ctx.auth.user.id, input.id)),
    ),
  importFile: protectedProcedure
    .input(z.object({ text: z.string() }))
    .mutation(({ ctx, input }) =>
      createWorkflow(
        ctx.auth.user,
        prepareImport(ctx.auth.user.id, input.text),
      ),
    ),
  exportFile: protectedProcedure
    .input(z.object({ id: idSchema }))
    .query(({ ctx, input }) => exportWorkflow(ctx.auth.user.id, input.id)),
  exportAll: protectedProcedure.query(({ ctx }) =>
    exportAllWorkflows(ctx.auth.user.id),
  ),
  remove: protectedProcedure
    .input(z.object({ id: idSchema }))
    .mutation(async ({ ctx, input }) => {
      const { nodes, ...workflow } = await notFoundAs(
        prisma.workflow.delete({
          where: { id: input.id, userId: ctx.auth.user.id },
          include: {
            nodes: {
              where: { type: NodeType.TELEGRAM_TRIGGER },
              select: { id: true, type: true, workflowId: true, data: true },
            },
          },
        }),
        WORKFLOW_NOT_FOUND,
      );
      void releaseTelegramTriggers(nodes, ctx.auth.user.id);
      return workflow;
    }),
  updateName: protectedProcedure
    .input(z.object({ id: idSchema, name: workflowNameSchema }))
    .mutation(({ ctx, input }) =>
      notFoundAs(
        prisma.workflow.update({
          where: { id: input.id, userId: ctx.auth.user.id },
          data: { name: input.name },
        }),
        WORKFLOW_NOT_FOUND,
      ),
    ),
  update: protectedProcedure
    .input(
      z.object({
        id: idSchema,
        nodes: nodesSchema,
        edges: edgesSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { workflow } = await saveWorkflowGraph({
        workflowId: input.id,
        userId: ctx.auth.user.id,
        nodes: input.nodes,
        edges: input.edges,
        getScheduleLimit: createScheduleLimit(ctx.auth.user),
      });
      return workflow;
    }),
  generateGoogleFormSecret: protectedProcedure
    .input(
      z.object({
        workflowId: idSchema,
        nodeId: idSchema,
        rotate: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) =>
      prisma.$transaction(async (tx) => {
        await lockWorkflow(tx, input.workflowId, ctx.auth.user.id);
        const node = await tx.node.findFirst({
          where: {
            id: input.nodeId,
            workflowId: input.workflowId,
            type: NodeType.GOOGLE_FORM_TRIGGER,
          },
        });

        if (!node) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Save the workflow before setting up Google Form",
          });
        }

        const nodeData = asRecord(node.data);

        if (
          typeof nodeData.secret === "string" &&
          nodeData.secret &&
          !input.rotate
        ) {
          return { secret: readNodeSecret(nodeData.secret) };
        }

        const secret = randomUUID();
        await tx.node.update({
          where: { id: node.id },
          data: { data: { ...nodeData, secret: persistNodeSecret(secret) } },
        });
        return { secret };
      }),
    ),
  getStripeWebhookConfig: protectedProcedure
    .input(z.object({ workflowId: idSchema, nodeId: idSchema }))
    .query(async ({ ctx, input }) => {
      const node = await prisma.node.findFirst({
        where: {
          id: input.nodeId,
          workflowId: input.workflowId,
          type: NodeType.STRIPE_TRIGGER,
          workflow: { userId: ctx.auth.user.id },
        },
        select: { data: true },
      });

      if (!node) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Save the workflow before setting up Stripe",
        });
      }

      const data = asRecord(node.data);

      return {
        configured: typeof data.webhookSecret === "string",
        allowedEventTypes:
          stripeEventTypesSchema.safeParse(data.allowedEventTypes).data ?? [],
      };
    }),
  saveStripeWebhookConfig: protectedProcedure
    .input(
      z.object({
        workflowId: idSchema,
        nodeId: idSchema,
        webhookSecret: stripeWebhookSecretSchema.optional(),
        allowedEventTypes: stripeEventTypesSchema.default([]),
      }),
    )
    .mutation(({ ctx, input }) =>
      prisma.$transaction(async (tx) => {
        await lockWorkflow(tx, input.workflowId, ctx.auth.user.id);
        const node = await tx.node.findFirst({
          where: {
            id: input.nodeId,
            workflowId: input.workflowId,
            type: NodeType.STRIPE_TRIGGER,
          },
        });

        if (!node) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Save the workflow before setting up Stripe",
          });
        }

        const data = asRecord(node.data);
        const webhookSecret = input.webhookSecret ?? data.webhookSecret;

        if (typeof webhookSecret !== "string") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Paste the signing secret from Stripe",
          });
        }

        await tx.node.update({
          where: { id: node.id },
          data: {
            data: {
              ...data,
              webhookSecret: persistNodeSecret(webhookSecret),
              allowedEventTypes: input.allowedEventTypes,
            },
          },
        });

        return {
          configured: true,
          allowedEventTypes: input.allowedEventTypes,
        };
      }),
    ),
  saveRequestHeader: protectedProcedure
    .input(
      z.object({
        workflowId: idSchema,
        nodeId: idSchema,
        header: savedHeaderInputSchema,
      }),
    )
    .mutation(({ ctx, input: { header, ...step } }) =>
      saveRequestHeader(
        { ...step, userId: ctx.auth.user.id },
        {
          name: header.name,
          value: toHeaderValue(header.kind, header.value),
        },
      ),
    ),
  removeRequestHeader: protectedProcedure
    .input(z.object({ workflowId: idSchema, nodeId: idSchema }))
    .mutation(({ ctx, input }) =>
      removeRequestHeader({ ...input, userId: ctx.auth.user.id }),
    ),
  execute: protectedProcedure
    .input(
      z.object({
        id: idSchema,
        nodes: nodesSchema.optional(),
        edges: edgesSchema.optional(),
        testTriggerId: idSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.auth.user.id;

      const workflow = input.nodes?.length
        ? (
            await saveWorkflowGraph({
              workflowId: input.id,
              userId,
              nodes: input.nodes,
              edges: input.edges ?? [],
              getScheduleLimit: createScheduleLimit(ctx.auth.user),
            })
          ).graph
        : await loadWorkflowGraph(input.id, userId);

      if (!workflow) {
        throw new TRPCError({ code: "NOT_FOUND", message: WORKFLOW_NOT_FOUND });
      }

      const testEvent = input.testTriggerId
        ? await getTestEvent(workflow.id, input.testTriggerId)
        : undefined;

      let started: Awaited<ReturnType<typeof startWorkflow>>;
      try {
        started = await startWorkflow(workflow.id, workflow, {
          initialData: testEvent?.data,
          startNodeId: input.testTriggerId,
        });
      } catch (error) {
        if (error instanceof WorkflowValidationError) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
        }
        throw error;
      }

      after(started.run);
      return {
        id: workflow.id,
        name: workflow.name,
        executionId: started.executionId,
        testData: testEvent?.source,
      };
    }),
  getOne: protectedProcedure
    .input(z.object({ id: idSchema }))
    .query(async ({ ctx, input }) => {
      const owned = {
        workflowId: input.id,
        workflow: { userId: ctx.auth.user.id },
      };
      const [workflow, savedNodes, connections] = await Promise.all([
        prisma.workflow.findFirst({
          where: { id: input.id, userId: ctx.auth.user.id },
          select: { id: true, name: true },
        }),
        prisma.node.findMany({
          where: owned,
          select: { id: true, type: true, position: true, data: true },
        }),
        prisma.connection.findMany({
          where: owned,
          select: {
            id: true,
            fromNodeId: true,
            toNodeId: true,
            fromOutput: true,
            toInput: true,
          },
        }),
      ]);

      if (!workflow) {
        throw new TRPCError({ code: "NOT_FOUND", message: WORKFLOW_NOT_FOUND });
      }

      const nodes: Node[] = savedNodes.map(
        (node: {
          id: string;
          type: string;
          position: unknown;
          data: unknown;
        }) => {
          return {
            id: node.id,
            type: node.type,
            position: node.position as { x: number; y: number },
            data: toClientNodeData(node),
          };
        },
      );

      const edges: Edge[] = connections.map(
        (connection: {
          id: string;
          fromNodeId: string;
          toNodeId: string;
          fromOutput: string;
          toInput: string;
        }) => ({
          id: connection.id,
          source: connection.fromNodeId,
          target: connection.toNodeId,
          sourceHandle: connection.fromOutput,
          targetHandle: connection.toInput,
        }),
      );

      return {
        id: workflow.id,
        name: workflow.name,
        nodes,
        edges,
      };
    }),
  getMany: protectedProcedure
    .input(z.object(listInput))
    .query(async ({ ctx, input }) => {
      const { page, pageSize, search } = input;
      const userId = ctx.auth.user.id;
      const [items, totalCount] = await loadWithoutAbandoned(() =>
        Promise.all([
          listWorkflows({
            userId,
            search,
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.workflow.count({
            where: { userId, name: containsText(search) },
          }),
        ]),
      );

      const totalPages = Math.ceil(totalCount / pageSize);
      const hasNextPage = page < totalPages;
      const hasPreviousPage = page > 1;

      return {
        items,
        page,
        pageSize,
        totalCount,
        totalPages,
        hasNextPage,
        hasPreviousPage,
      };
    }),
  executeNode: protectedProcedure
    .input(
      z.object({
        workflowId: idSchema,
        nodeId: idSchema,
        mockContext: z.record(z.string(), z.any()).optional(),
        nodeType: z.string().optional(),
        nodeData: z.record(z.string(), z.any()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await executeNodeForTest({
        workflowId: input.workflowId,
        nodeId: input.nodeId,
        userId: ctx.auth.user.id,
        mockContext: input.mockContext,
        nodeType: input.nodeType,
        nodeData: input.nodeData,
      });

      if (!result.success) {
        const code = result.error?.startsWith("Step not found")
          ? "NOT_FOUND"
          : result.error === "Unauthorized"
            ? "FORBIDDEN"
            : "BAD_REQUEST";

        throw new TRPCError({
          code,
          message:
            !result.error || isInternalMessage(result.error)
              ? "This step failed"
              : result.error,
        });
      }

      return {
        success: true,
        nodeId: input.nodeId,
        output: redactExecutionOutput(result.output),
      };
    }),
});

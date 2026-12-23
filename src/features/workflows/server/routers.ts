import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import type { Edge, Node } from "@xyflow/react";
import { after } from "next/server";
import { generateSlug } from "random-word-slugs";
import { z } from "zod";
import { FREE_WORKFLOW_LIMIT } from "@/config/constants";
import {
  persistNodeSecret,
  readNodeSecret,
} from "@/features/credentials/lib/node-secret";
import { isAiNodeType } from "@/features/executions/components/ai-node/config";
import { isWebhookMessageNodeType } from "@/features/executions/components/webhook-message/config";
import { redactExecutionOutput } from "@/features/executions/lib/redact-execution-output";
import { startWorkflow } from "@/features/executions/lib/start-workflow";
import { executeNodeForTest } from "@/features/executions/lib/test-executor";
import { WorkflowValidationError } from "@/features/executions/lib/workflow-error";
import {
  stripeEventTypesSchema,
  stripeWebhookSecretSchema,
} from "@/features/triggers/components/stripe-trigger/schema";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { containsText, listInput } from "@/lib/list-input";
import { hasActivePlan } from "@/lib/polar-customer";
import { isInternalMessage, notFoundAs } from "@/trpc/errors";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import {
  asRecord,
  edgesSchema,
  idSchema,
  nodesSchema,
  workflowNameSchema,
} from "./graph";
import {
  lockWorkflow,
  saveWorkflowGraph,
  WORKFLOW_NOT_FOUND,
} from "./save-graph";

export const workflowsRouter = createTRPCRouter({
  create: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.auth.user.id;

    const existingCount = await prisma.workflow.count({ where: { userId } });
    const plan =
      existingCount < FREE_WORKFLOW_LIMIT
        ? "inactive"
        : await hasActivePlan(ctx.auth.user);

    if (plan === "unknown") {
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message:
          "We could not check your plan right now. Try again in a moment.",
      });
    }

    return prisma.$transaction(async (tx) => {
      if (plan !== "active") {
        await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
        const workflowCount = await tx.workflow.count({ where: { userId } });

        if (workflowCount >= FREE_WORKFLOW_LIMIT) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: `Free plan is limited to ${FREE_WORKFLOW_LIMIT} workflows. Upgrade to create more.`,
          });
        }
      }

      return tx.workflow.create({
        data: {
          name: generateSlug(3),
          userId,
          nodes: {
            create: {
              type: NodeType.INITIAL,
              position: { x: 0, y: 0 },
              name: NodeType.INITIAL,
            },
          },
        },
      });
    });
  }),
  remove: protectedProcedure
    .input(z.object({ id: idSchema }))
    .mutation(({ ctx, input }) =>
      notFoundAs(
        prisma.workflow.delete({
          where: { id: input.id, userId: ctx.auth.user.id },
        }),
        WORKFLOW_NOT_FOUND,
      ),
    ),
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
    .mutation(({ ctx, input }) =>
      saveWorkflowGraph({
        workflowId: input.id,
        userId: ctx.auth.user.id,
        nodes: input.nodes,
        edges: input.edges,
      }),
    ),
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
            message: "Save the Google Form Trigger before configuring it",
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
          message: "Save the Stripe Trigger before configuring it",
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
            message: "Save the Stripe Trigger before configuring it",
          });
        }

        const data = asRecord(node.data);
        const webhookSecret = input.webhookSecret ?? data.webhookSecret;

        if (typeof webhookSecret !== "string") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Stripe webhook signing secret is required",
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
  execute: protectedProcedure
    .input(
      z.object({
        id: idSchema,
        nodes: nodesSchema.optional(),
        edges: edgesSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.auth.user.id;

      const workflow = input.nodes?.length
        ? await saveWorkflowGraph({
            workflowId: input.id,
            userId,
            nodes: input.nodes,
            edges: input.edges ?? [],
          })
        : await prisma.workflow.findFirst({
            where: { id: input.id, userId },
            select: { id: true, name: true },
          });

      if (!workflow) {
        throw new TRPCError({ code: "NOT_FOUND", message: WORKFLOW_NOT_FOUND });
      }

      let started: Awaited<ReturnType<typeof startWorkflow>>;
      try {
        started = await startWorkflow(workflow.id);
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
      };
    }),
  getOne: protectedProcedure
    .input(z.object({ id: idSchema }))
    .query(async ({ ctx, input }) => {
      const workflow = await prisma.workflow.findFirst({
        where: { id: input.id, userId: ctx.auth.user.id },
        include: { nodes: true, connection: true },
      });

      if (!workflow) {
        throw new TRPCError({ code: "NOT_FOUND", message: WORKFLOW_NOT_FOUND });
      }

      const nodes: Node[] = workflow.nodes.map(
        (node: {
          id: string;
          type: string;
          position: unknown;
          data: unknown;
        }) => {
          const data = { ...asRecord(node.data) };

          if (node.type === NodeType.GOOGLE_FORM_TRIGGER) {
            delete data.secret;
          }

          if (node.type === NodeType.STRIPE_TRIGGER) {
            delete data.webhookSecret;
          }

          if (isAiNodeType(node.type)) {
            delete data.apiKey;
          }

          if (isWebhookMessageNodeType(node.type)) {
            delete data.webhookUrl;
          }

          return {
            id: node.id,
            type: node.type,
            position: node.position as { x: number; y: number },
            data,
          };
        },
      );

      const edges: Edge[] = workflow.connection.map(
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

      const [items, totalCount] = await Promise.all([
        prisma.workflow.findMany({
          skip: (page - 1) * pageSize,
          take: pageSize,
          where: {
            userId: ctx.auth.user.id,
            name: containsText(search),
          },
          orderBy: {
            updatedAt: "desc",
          },
        }),
        prisma.workflow.count({
          where: {
            userId: ctx.auth.user.id,
            name: containsText(search),
          },
        }),
      ]);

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
        const code = result.error?.startsWith("Node not found")
          ? "NOT_FOUND"
          : result.error === "Unauthorized"
            ? "FORBIDDEN"
            : "BAD_REQUEST";

        throw new TRPCError({
          code,
          message:
            !result.error || isInternalMessage(result.error)
              ? "Node execution failed"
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

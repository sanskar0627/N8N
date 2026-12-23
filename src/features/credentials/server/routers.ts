import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { CREDENTIAL_TYPES } from "@/features/credentials/config";
import {
  createCredentialSchema,
  updateCredentialSchema,
} from "@/features/credentials/schema";
import prisma from "@/lib/db";
import { containsText, listInput } from "@/lib/list-input";
import { notFoundAs } from "@/trpc/errors";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { storeCredentialValue } from "../lib/credential-value";
import {
  isAllowedWebhookUrl,
  isWebhookCredentialType,
} from "../lib/webhook-url";

const credentialPublicSelect = {
  id: true,
  name: true,
  type: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const credentialsRouter = createTRPCRouter({
  create: protectedProcedure
    .input(createCredentialSchema)
    .mutation(({ ctx, input }) =>
      prisma.credential.create({
        data: {
          name: input.name,
          type: input.type,
          value: storeCredentialValue(input.value),
          userId: ctx.auth.user.id,
        },
        select: credentialPublicSelect,
      }),
    ),

  update: protectedProcedure
    .input(updateCredentialSchema)
    .mutation(async ({ ctx, input }) => {
      const existing = await prisma.credential.findFirst({
        where: { id: input.id, userId: ctx.auth.user.id },
        select: { id: true, type: true },
      });

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Credential not found",
        });
      }

      if (
        input.value &&
        isWebhookCredentialType(existing.type) &&
        !isAllowedWebhookUrl(input.value, existing.type)
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            existing.type === "DISCORD"
              ? "Enter a valid Discord webhook URL"
              : "Enter a valid Slack webhook URL",
        });
      }

      return prisma.credential.update({
        where: { id: existing.id },
        data: {
          name: input.name,
          ...(input.value ? { value: storeCredentialValue(input.value) } : {}),
        },
        select: credentialPublicSelect,
      });
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const credential = await prisma.credential.findFirst({
        where: { id: input.id, userId: ctx.auth.user.id },
        select: credentialPublicSelect,
      });

      if (!credential) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Credential not found",
        });
      }

      const workflows = await prisma.workflow.findMany({
        where: {
          userId: ctx.auth.user.id,
          nodes: {
            some: { data: { path: ["credentialId"], equals: input.id } },
          },
        },
        select: { name: true },
        orderBy: { updatedAt: "desc" },
      });

      if (workflows.length > 0) {
        const names = workflows.slice(0, 3).map(({ name }) => `"${name}"`);
        const others = workflows.length - names.length;
        throw new TRPCError({
          code: "CONFLICT",
          message: `This credential is used by ${names.join(", ")}${others > 0 ? ` and ${others} more` : ""}. Choose another credential there first.`,
        });
      }

      await notFoundAs(
        prisma.credential.delete({ where: { id: credential.id } }),
        "Credential not found",
      );
      return credential;
    }),

  getOne: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const credential = await prisma.credential.findFirst({
        where: { id: input.id, userId: ctx.auth.user.id },
        select: credentialPublicSelect,
      });

      if (!credential) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Credential not found",
        });
      }

      return credential;
    }),

  getMany: protectedProcedure
    .input(z.object(listInput))
    .query(async ({ ctx, input }) => {
      const where = {
        userId: ctx.auth.user.id,
        name: containsText(input.search),
      };
      const [items, totalCount] = await Promise.all([
        prisma.credential.findMany({
          where,
          select: credentialPublicSelect,
          orderBy: { updatedAt: "desc" },
          skip: (input.page - 1) * input.pageSize,
          take: input.pageSize,
        }),
        prisma.credential.count({ where }),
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

  getByType: protectedProcedure
    .input(z.object({ type: z.enum(CREDENTIAL_TYPES) }))
    .query(({ ctx, input }) =>
      prisma.credential.findMany({
        where: { userId: ctx.auth.user.id, type: input.type },
        select: credentialPublicSelect,
        orderBy: { name: "asc" },
      }),
    ),
});

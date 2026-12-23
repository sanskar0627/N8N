import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { readCredentialValue } from "@/features/credentials/lib/credential-value";
import { createRateLimiter } from "@/features/triggers/lib/rate-limit";
import prisma from "@/lib/db";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { AI_PROVIDER_IDS, type AiModel } from "../providers";
import {
  fetchModels,
  ModelListError,
  type ModelListProblem,
} from "./fetch-models";
import { createModelCache } from "./model-cache";

const allowLoad = createRateLimiter(20);
const modelCache = createModelCache();

type ModelList = { models: AiModel[]; problem: ModelListProblem | null };

const findKey = async (
  userId: string,
  provider: (typeof AI_PROVIDER_IDS)[number],
  credentialId: string | undefined,
) => {
  const credential = credentialId
    ? await prisma.credential.findFirst({
        where: { id: credentialId, userId, type: provider },
        select: { id: true, value: true, updatedAt: true },
      })
    : null;
  if (!credential) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This credential is gone. Pick another one.",
    });
  }
  return {
    cacheKey: `${provider}:${credential.id}:${credential.updatedAt.getTime()}`,
    readValue: () => readCredentialValue(credential.value),
  };
};

export const aiRouter = createTRPCRouter({
  listModels: protectedProcedure
    .input(
      z.object({
        provider: z.enum(AI_PROVIDER_IDS),
        credentialId: z.string().min(1).max(128).optional(),
      }),
    )
    .query(async ({ ctx, input }): Promise<ModelList> => {
      const { provider, credentialId } = input;
      const userId = ctx.auth.user.id;
      const { cacheKey, readValue } =
        provider === "OPENROUTER"
          ? { cacheKey: provider, readValue: () => "" }
          : await findKey(userId, provider, credentialId);

      const cached = modelCache.getFresh(cacheKey);
      if (cached) return { models: cached, problem: null };

      if (!allowLoad(userId).allowed) return { models: [], problem: "busy" };

      try {
        const models = await modelCache.load(cacheKey, () =>
          fetchModels(provider, readValue()),
        );
        return { models, problem: null };
      } catch (error) {
        if (!(error instanceof ModelListError)) throw error;
        return { models: [], problem: error.problem };
      }
    }),
});

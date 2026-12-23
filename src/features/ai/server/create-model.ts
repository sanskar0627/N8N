import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { type LanguageModel, wrapLanguageModel } from "ai";
import type { AiProviderId } from "../providers";

type ProviderModel = Parameters<typeof wrapLanguageModel>[0]["model"];

type ModelFactory = (apiKey: string, model: string) => ProviderModel;

const withNewLengthField = ({
  max_tokens,
  ...body
}: Record<string, unknown>) =>
  max_tokens === undefined
    ? body
    : { ...body, max_completion_tokens: max_tokens };

const openAiStyle =
  (
    name: string,
    baseURL: string,
    transformRequestBody?: typeof withNewLengthField,
  ): ModelFactory =>
  (apiKey, model) =>
    createOpenAICompatible({ name, baseURL, apiKey, transformRequestBody })(
      model,
    );

const MODEL_FACTORIES: Record<AiProviderId, ModelFactory> = {
  OPENROUTER: (apiKey, model) => createOpenRouter({ apiKey })(model),
  GEMINI: (apiKey, model) => createGoogleGenerativeAI({ apiKey })(model),
  ANTHROPIC: (apiKey, model) => createAnthropic({ apiKey })(model),
  OPENAI: openAiStyle(
    "openai",
    "https://api.openai.com/v1",
    withNewLengthField,
  ),
  GROQ: openAiStyle(
    "groq",
    "https://api.groq.com/openai/v1",
    withNewLengthField,
  ),
  MISTRAL: openAiStyle("mistral", "https://api.mistral.ai/v1"),
  DEEPSEEK: openAiStyle("deepseek", "https://api.deepseek.com"),
  XAI: openAiStyle("xai", "https://api.x.ai/v1"),
};

const hasJsonMode = (provider: AiProviderId, model: string) =>
  provider !== "ANTHROPIC" && !model.startsWith("gemma");

export const createAiModel = ({
  provider,
  apiKey,
  model,
  answerAsJson,
}: {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  answerAsJson: boolean;
}): LanguageModel => {
  const created = MODEL_FACTORIES[provider](apiKey, model);
  if (!answerAsJson || !hasJsonMode(provider, model)) return created;
  return wrapLanguageModel({
    model: created,
    middleware: {
      transformParams: async ({ params }) => ({
        ...params,
        responseFormat: { type: "json" },
      }),
    },
  });
};

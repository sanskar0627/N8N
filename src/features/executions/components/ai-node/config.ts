import { mapModel } from "@/features/ai/lib/model-ids";
import {
  AI_PROVIDERS,
  type AiModel,
  type AiProviderId,
} from "@/features/ai/providers";
import { CredentialType, NodeType } from "@/generated/prisma/enums";

export const AI_NODE_TYPES = [
  NodeType.OPENAI,
  NodeType.ANTHROPIC,
  NodeType.GEMINI,
  NodeType.OPENROUTER,
  NodeType.GROQ,
  NodeType.MISTRAL,
  NodeType.DEEPSEEK,
  NodeType.XAI,
] as const;

export type AiNodeType = (typeof AI_NODE_TYPES)[number];

type AiNodeConfig = {
  name: string;
  outputField: string;
  icon: string;
  providers: readonly [AiProviderId, ...AiProviderId[]];
  defaultProvider: AiProviderId;
  defaultModel: string;
  vendor?: AiProviderId;
};

const NEW_OUTPUT_FIELD = "aiResponse";

export const JSON_OUTPUT_FIELD = "data";

export const AI_NODE_CONFIG = {
  [NodeType.OPENAI]: {
    name: "OpenAI",
    outputField: "openAIResponse",
    icon: "/logos/openai.svg",
    providers: [CredentialType.OPENROUTER, CredentialType.OPENAI],
    defaultProvider: CredentialType.OPENROUTER,
    defaultModel: AI_PROVIDERS.OPENROUTER.defaultModel,
  },
  [NodeType.ANTHROPIC]: {
    name: "Anthropic",
    outputField: "anthropicResponse",
    icon: "/logos/anthropic.svg",
    providers: [CredentialType.ANTHROPIC, CredentialType.OPENROUTER],
    defaultProvider: CredentialType.ANTHROPIC,
    defaultModel: AI_PROVIDERS.ANTHROPIC.defaultModel,
    vendor: CredentialType.ANTHROPIC,
  },
  [NodeType.GEMINI]: {
    name: "Gemini",
    outputField: "geminiResponse",
    icon: "/logos/gemini.svg",
    providers: [CredentialType.GEMINI, CredentialType.OPENROUTER],
    defaultProvider: CredentialType.GEMINI,
    defaultModel: AI_PROVIDERS.GEMINI.defaultModel,
    vendor: CredentialType.GEMINI,
  },
  [NodeType.OPENROUTER]: {
    name: "OpenRouter",
    outputField: NEW_OUTPUT_FIELD,
    icon: "/logos/openrouter.svg",
    providers: [CredentialType.OPENROUTER],
    defaultProvider: CredentialType.OPENROUTER,
    defaultModel: AI_PROVIDERS.OPENROUTER.defaultModel,
  },
  [NodeType.GROQ]: {
    name: "Groq",
    outputField: NEW_OUTPUT_FIELD,
    icon: "/logos/groq.svg",
    providers: [CredentialType.GROQ],
    defaultProvider: CredentialType.GROQ,
    defaultModel: AI_PROVIDERS.GROQ.defaultModel,
  },
  [NodeType.MISTRAL]: {
    name: "Mistral",
    outputField: NEW_OUTPUT_FIELD,
    icon: "/logos/mistral.svg",
    providers: [CredentialType.MISTRAL, CredentialType.OPENROUTER],
    defaultProvider: CredentialType.MISTRAL,
    defaultModel: AI_PROVIDERS.MISTRAL.defaultModel,
    vendor: CredentialType.MISTRAL,
  },
  [NodeType.DEEPSEEK]: {
    name: "DeepSeek",
    outputField: NEW_OUTPUT_FIELD,
    icon: "/logos/deepseek.svg",
    providers: [CredentialType.DEEPSEEK, CredentialType.OPENROUTER],
    defaultProvider: CredentialType.DEEPSEEK,
    defaultModel: AI_PROVIDERS.DEEPSEEK.defaultModel,
    vendor: CredentialType.DEEPSEEK,
  },
  [NodeType.XAI]: {
    name: "xAI",
    outputField: NEW_OUTPUT_FIELD,
    icon: "/logos/xai.svg",
    providers: [CredentialType.XAI, CredentialType.OPENROUTER],
    defaultProvider: CredentialType.XAI,
    defaultModel: AI_PROVIDERS.XAI.defaultModel,
    vendor: CredentialType.XAI,
  },
} as const satisfies Record<AiNodeType, AiNodeConfig>;

export const getAiNodeConfig = (type: AiNodeType): AiNodeConfig =>
  AI_NODE_CONFIG[type];

export const isAiNodeType = (value: string): value is AiNodeType =>
  AI_NODE_TYPES.some((nodeType) => nodeType === value);

export const resolveAiProvider = (
  type: AiNodeType,
  data: Record<string, unknown> | undefined,
): AiProviderId | null => {
  const { providers, defaultProvider } = getAiNodeConfig(type);
  const chosen = data?.provider;
  if (chosen === undefined || chosen === null || chosen === "") {
    return defaultProvider;
  }
  return providers.find((provider) => provider === chosen) ?? null;
};

export const canUseStoredKey = (
  type: string,
  data: Record<string, unknown> | undefined,
) =>
  !isAiNodeType(type) ||
  resolveAiProvider(type, data) === getAiNodeConfig(type).defaultProvider;

export const getDefaultModel = (type: AiNodeType, provider: AiProviderId) => {
  const { defaultProvider, defaultModel } = getAiNodeConfig(type);
  if (provider === defaultProvider) return defaultModel;
  return (
    mapModel(defaultModel, defaultProvider, provider) ??
    AI_PROVIDERS[provider].defaultModel
  );
};

export const getSuggestedModels = (
  type: AiNodeType,
  provider: AiProviderId,
): readonly AiModel[] => {
  const { vendor } = getAiNodeConfig(type);
  if (!vendor || provider !== CredentialType.OPENROUTER) {
    return AI_PROVIDERS[provider].suggestedModels;
  }
  return AI_PROVIDERS[vendor].suggestedModels.map((model) => ({
    ...model,
    id: mapModel(model.id, vendor, provider) ?? model.id,
  }));
};

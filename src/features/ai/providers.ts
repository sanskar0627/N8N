import { CredentialType } from "@/generated/prisma/enums";

export const AI_PROVIDER_IDS = [
  CredentialType.OPENROUTER,
  CredentialType.GEMINI,
  CredentialType.ANTHROPIC,
  CredentialType.OPENAI,
  CredentialType.GROQ,
  CredentialType.MISTRAL,
  CredentialType.DEEPSEEK,
  CredentialType.XAI,
] as const;

export type AiProviderId = (typeof AI_PROVIDER_IDS)[number];

export type AiModel = {
  id: string;
  name: string;
  context?: number;
  isFree?: boolean;
  aliases?: string[];
};

export type AiProvider = {
  name: string;
  hint: string;
  credentialLabel: string;
  setupSteps: readonly string[];
  defaultModel: string;
  maxTemperature: number;
  suggestedModels: readonly AiModel[];
};

const MILLION = 1_000_000;

export const AI_PROVIDERS: Record<AiProviderId, AiProvider> = {
  [CredentialType.OPENROUTER]: {
    name: "OpenRouter",
    hint: "One key for hundreds of models, some of them free",
    credentialLabel: "OpenRouter key",
    setupSteps: [
      "Create a free account at openrouter.ai",
      "Open Keys and create a key",
      "Copy the key and add it here",
    ],
    defaultModel: "nvidia/nemotron-3.5-lightning:free",
    maxTemperature: 2,
    suggestedModels: [
      {
        id: "nvidia/nemotron-3.5-lightning:free",
        name: "NVIDIA: Nemotron 3.5 Lightning",
        context: MILLION,
        isFree: true,
      },
      {
        id: "z-ai/glm-5.3:free",
        name: "Z.ai: GLM 5.3",
        context: 1_048_576,
        isFree: true,
      },
      {
        id: "openai/gpt-6-luna",
        name: "OpenAI: GPT-6 Luna",
        context: 1_050_000,
      },
      {
        id: "anthropic/claude-sonnet-5.6",
        name: "Anthropic: Claude Sonnet 5.6",
        context: MILLION,
      },
      {
        id: "google/gemini-3.6-flash",
        name: "Google: Gemini 3.6 Flash",
        context: 1_048_576,
      },
      {
        id: "deepseek/deepseek-v4.1-flash",
        name: "DeepSeek: DeepSeek V4.1 Flash",
        context: 1_048_576,
      },
    ],
  },
  [CredentialType.GEMINI]: {
    name: "Google",
    hint: "Use a key from Google AI Studio",
    credentialLabel: "Gemini key",
    setupSteps: [
      "Open Google AI Studio at aistudio.google.com",
      "Choose Get API key and create a key",
      "Copy the key and add it here",
    ],
    defaultModel: "gemini-3.6-flash",
    maxTemperature: 2,
    suggestedModels: [
      {
        id: "gemini-3.6-flash",
        name: "Gemini 3.6 Flash",
        context: 1_048_576,
      },
      {
        id: "gemini-3.8-flash",
        name: "Gemini 3.8 Flash",
        context: 1_048_576,
      },
      {
        id: "gemini-3.5-flash-lite",
        name: "Gemini 3.5 Flash-Lite",
        context: 1_048_576,
      },
      { id: "gemini-4-argon", name: "Gemini 4 Argon", context: 1_048_576 },
    ],
  },
  [CredentialType.ANTHROPIC]: {
    name: "Anthropic",
    hint: "Use a key from the Claude Console",
    credentialLabel: "Anthropic key",
    setupSteps: [
      "Open the Claude Console at platform.claude.com",
      "Open API keys and create a key",
      "Copy the key and add it here",
    ],
    defaultModel: "claude-sonnet-5-6",
    maxTemperature: 1,
    suggestedModels: [
      { id: "claude-sonnet-5-6", name: "Claude Sonnet 5.6", context: MILLION },
      { id: "claude-haiku-5-5", name: "Claude Haiku 5.5", context: MILLION },
      { id: "claude-opus-5-6", name: "Claude Opus 5.6", context: MILLION },
    ],
  },
  [CredentialType.OPENAI]: {
    name: "OpenAI",
    hint: "Use a key from your own OpenAI account",
    credentialLabel: "OpenAI key",
    setupSteps: [
      "Open platform.openai.com/api-keys",
      "Create a new secret key",
      "Copy the key and add it here",
    ],
    defaultModel: "gpt-6-luna",
    maxTemperature: 2,
    suggestedModels: [
      { id: "gpt-6-luna", name: "GPT-6 Luna", context: 1_050_000 },
      { id: "gpt-6.2-sol", name: "GPT-6.2 Sol", context: 1_050_000 },
      { id: "gpt-6.3-astra", name: "GPT-6.3 Astra", context: 1_050_000 },
      { id: "gpt-5.4-mini", name: "GPT-5.4 Mini", context: 400_000 },
    ],
  },
  [CredentialType.GROQ]: {
    name: "Groq",
    hint: "Use a key from your Groq account",
    credentialLabel: "Groq key",
    setupSteps: [
      "Create a free account at console.groq.com",
      "Open API Keys and create a key",
      "Copy the key and add it here",
    ],
    defaultModel: "openai/gpt-oss-120b",
    maxTemperature: 2,
    suggestedModels: [
      { id: "openai/gpt-oss-120b", name: "GPT-OSS 120B", context: 131_072 },
      { id: "openai/gpt-oss-20b", name: "GPT-OSS 20B", context: 131_072 },
      {
        id: "llama-3.3-70b-versatile",
        name: "Llama 3.3 70B Versatile",
        context: 131_072,
      },
      {
        id: "llama-3.1-8b-instant",
        name: "Llama 3.1 8B Instant",
        context: 131_072,
      },
    ],
  },
  [CredentialType.MISTRAL]: {
    name: "Mistral",
    hint: "Use a key from your Mistral account",
    credentialLabel: "Mistral key",
    setupSteps: [
      "Open console.mistral.ai and sign in",
      "Open API keys and create a key",
      "Copy the key and add it here",
    ],
    defaultModel: "mistral-5-flash",
    maxTemperature: 1.5,
    suggestedModels: [
      { id: "mistral-5-flash", name: "Mistral 5 Flash", context: MILLION },
      { id: "mistral-large-4-0", name: "Mistral Large 4", context: MILLION },
      { id: "mistral-small-2603", name: "Mistral Small 4", context: 262_144 },
    ],
  },
  [CredentialType.DEEPSEEK]: {
    name: "DeepSeek",
    hint: "Use a key from your DeepSeek account",
    credentialLabel: "DeepSeek key",
    setupSteps: [
      "Open platform.deepseek.com and sign in",
      "Open API keys and create a key",
      "Copy the key and add it here",
    ],
    defaultModel: "deepseek-flash",
    maxTemperature: 2,
    suggestedModels: [
      { id: "deepseek-flash", name: "DeepSeek Flash", context: MILLION },
      { id: "deepseek-v4-pro", name: "DeepSeek V4 Pro", context: MILLION },
    ],
  },
  [CredentialType.XAI]: {
    name: "xAI",
    hint: "Use a key from the xAI console",
    credentialLabel: "xAI key",
    setupSteps: [
      "Open console.x.ai and sign in",
      "Open API keys and create a key",
      "Copy the key and add it here",
    ],
    defaultModel: "grok-4.7",
    maxTemperature: 2,
    suggestedModels: [
      { id: "grok-4.7", name: "Grok 4.7", context: 500_000 },
      { id: "grok-4.5", name: "Grok 4.5", context: 500_000 },
      { id: "grok-4.3", name: "Grok 4.3", context: MILLION },
    ],
  },
};

export const isAiProviderId = (value: unknown): value is AiProviderId =>
  AI_PROVIDER_IDS.some((provider) => provider === value);

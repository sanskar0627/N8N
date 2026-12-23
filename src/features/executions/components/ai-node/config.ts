import { CredentialType, NodeType } from "@/generated/prisma/enums";

export const AI_NODE_TYPES = [
  NodeType.OPENAI,
  NodeType.ANTHROPIC,
  NodeType.GEMINI,
] as const;

export type AiNodeType = (typeof AI_NODE_TYPES)[number];

export const AI_NODE_CONFIG = {
  [NodeType.OPENAI]: {
    name: "OpenAI",
    credentialLabel: "OpenRouter key",
    setupSteps: [
      "Create a free account at openrouter.ai",
      "Open Keys and create a key",
      "Copy the key and add it here",
    ],
    credentialPlaceholder: "sk-or-v1-...",
    credentialType: CredentialType.OPENROUTER,
    defaultModel: "nvidia/nemotron-3.5-lightning:free",
    models: ["nvidia/nemotron-3.5-lightning:free", "openai/gpt-4o-mini"],
    modelHint: "Any model ID from OpenRouter, written as provider/model.",
    outputField: "openAIResponse",
    icon: "/logos/openai.svg",
  },
  [NodeType.ANTHROPIC]: {
    name: "Anthropic",
    credentialLabel: "Anthropic key",
    setupSteps: [
      "Open the Anthropic Console at console.anthropic.com",
      "Open API keys and create a key",
      "Copy the key and add it here",
    ],
    credentialPlaceholder: "sk-ant-...",
    credentialType: CredentialType.ANTHROPIC,
    defaultModel: "claude-sonnet-4-5",
    models: [
      "claude-sonnet-4-5",
      "claude-haiku-5-5",
      "claude-sonnet-5-6",
      "claude-opus-5-6",
    ],
    modelHint: "Any Claude model ID your API key can use.",
    outputField: "anthropicResponse",
    icon: "/logos/anthropic.svg",
  },
  [NodeType.GEMINI]: {
    name: "Gemini",
    credentialLabel: "Gemini key",
    setupSteps: [
      "Open Google AI Studio at aistudio.google.com",
      "Choose Get API key and create a key",
      "Copy the key and add it here",
    ],
    credentialPlaceholder: "AIza...",
    credentialType: CredentialType.GEMINI,
    defaultModel: "gemini-3.6-flash",
    models: ["gemini-3.6-flash"],
    modelHint: "Any Gemini model ID your API key can use.",
    outputField: "geminiResponse",
    icon: "/logos/gemini.svg",
  },
} as const;

export const isAiNodeType = (value: string): value is AiNodeType =>
  AI_NODE_TYPES.some((nodeType) => nodeType === value);

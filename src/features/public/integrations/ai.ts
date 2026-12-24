import { AI_PROVIDERS } from "@/features/ai/providers";
import { AI_NODE_TYPES } from "@/features/executions/components/ai-node/config";
import { CredentialType, NodeType } from "@/generated/prisma/enums";
import type { IntegrationContent } from "./types";

const OWN_KEY =
  "You pay the provider for what you use. M9M adds no charge for each run or token.";
const TEXT_ONLY =
  "It works with text. You cannot give it pictures, audio or files.";
const NO_MEMORY =
  "Each run starts fresh. The model does not remember earlier runs.";

export const AI_INTEGRATIONS: IntegrationContent[] = [
  {
    slug: "gemini",
    kind: "ai",
    name: "Google Gemini",
    title: "Use Google Gemini in a workflow",
    description:
      "Add Gemini to an automation to sum up, sort, translate or draft text with your own Google AI Studio key. Setup, settings and limits.",
    answer:
      "The Gemini step in M9M sends a prompt to Google Gemini and passes the answer to the next step. You use your own key from Google AI Studio. Most ready-made AI workflows in M9M use this step.",
    types: [NodeType.GEMINI],
    credential: CredentialType.GEMINI,
    ideas: [
      "Sum up new posts from a feed.",
      "Decide if feedback is good or bad.",
      "Draft an answer to a question from a form.",
    ],
    goodToKnow: [
      `New Gemini steps start with ${AI_PROVIDERS.GEMINI.suggestedModels[0].name}. You can choose another model in the step.`,
      "Turn on Answer as JSON when you need separate values, such as a score and a reason.",
      OWN_KEY,
      "If you already have an OpenRouter key, the Gemini step can use that instead.",
    ],
    limits: [TEXT_ONLY, NO_MEMORY],
    related: ["openrouter", "ai-models", "telegram"],
  },
  {
    slug: "openai",
    kind: "ai",
    name: "OpenAI",
    title: "Use OpenAI GPT models in a workflow",
    description:
      "Add GPT models to an automation with your own OpenAI key or one OpenRouter key. How the two ways differ, settings, limits and ideas.",
    answer:
      "The OpenAI step in M9M sends a prompt to a GPT model and gives the answer to the next step. It can connect in two ways: with a key from your own OpenAI account, or with an OpenRouter key.",
    types: [NodeType.OPENAI],
    credential: CredentialType.OPENAI,
    ideas: [
      "Write a short summary of a long answer from a web API.",
      "Give each support question one of your own labels.",
      "Rewrite a rough note as a friendly email.",
    ],
    goodToKnow: [
      "A ChatGPT subscription does not include API use. You need an account on the OpenAI platform.",
      "New OpenAI steps are set to OpenRouter and a free model. Change the connection in the step to use your own OpenAI key.",
      OWN_KEY,
    ],
    limits: [
      TEXT_ONLY,
      NO_MEMORY,
      "It does not use the custom GPTs you made in ChatGPT.",
    ],
    related: ["openrouter", "ai-models", "http-request"],
  },
  {
    slug: "claude",
    kind: "ai",
    name: "Claude by Anthropic",
    keyOwner: "Anthropic",
    title: "Use Claude in a workflow",
    description:
      "Add Anthropic's Claude models to an automation with your own API key, and use the answer in the next step. Setup, settings and limits.",
    answer:
      "The Anthropic step in M9M sends a prompt to a Claude model and gives the answer to the next step. You use a key from the Claude Console, or an OpenRouter key if you already have one.",
    types: [NodeType.ANTHROPIC],
    credential: CredentialType.ANTHROPIC,
    ideas: [
      "Rewrite a rough draft in the tone of your company.",
      "Compare its answer with another model and let a third one judge.",
      "Read a long text and return only the decisions in it.",
    ],
    goodToKnow: [
      `New Anthropic steps start with ${AI_PROVIDERS.ANTHROPIC.suggestedModels[0].name}. You can choose another model in the step.`,
      "A Claude subscription and API credit are separate. The step needs an API key from the Claude Console.",
      `The Creativity setting goes from 0 to ${AI_PROVIDERS.ANTHROPIC.maxTemperature} here. Some other providers allow higher numbers.`,
      OWN_KEY,
    ],
    limits: [TEXT_ONLY, NO_MEMORY],
    related: ["ai-models", "openrouter", "gemini"],
  },
  {
    slug: "openrouter",
    kind: "ai",
    name: "OpenRouter",
    title: "Use OpenRouter models in a workflow",
    description:
      "Use hundreds of AI models in your automations with one OpenRouter key, including free ones. Setup, choosing a model, limits and ideas.",
    answer:
      "The OpenRouter step in M9M gives your workflow access to hundreds of AI models from many companies with one key. Some of the models are free, which makes it a good place to start.",
    types: [NodeType.OPENROUTER],
    credential: CredentialType.OPENROUTER,
    ideas: [
      "Ask two models the same question and compare the answers.",
      "Build with a free model first and switch to a stronger one later.",
      "Use a small, cheap model for simple sorting.",
    ],
    goodToKnow: [
      `New OpenRouter steps start with a free model, ${AI_PROVIDERS.OPENROUTER.suggestedModels[0].name}.`,
      "You search the model list inside the step. Free models are marked.",
      "The same key also works in the Gemini, OpenAI, Anthropic, Mistral, DeepSeek and xAI steps.",
    ],
    limits: [
      "Free models have limits and can be busy. Do not use them for something that must always work.",
      TEXT_ONLY,
      NO_MEMORY,
    ],
    related: ["ai-models", "gemini", "openai"],
  },
  {
    slug: "ai-models",
    kind: "ai",
    name: "All AI providers",
    title: "AI models you can use with your own API key",
    description:
      "All AI providers in M9M in one table: Gemini, OpenAI, Claude, Groq, Mistral, DeepSeek, xAI and OpenRouter, with keys and first models.",
    answer: `M9M has ${AI_NODE_TYPES.length} AI steps: OpenAI, Anthropic, Gemini, OpenRouter, Groq, Mistral, DeepSeek and xAI. You bring your own API key, and every step has the same settings, so you can change the provider without learning a new tool.`,
    types: [...AI_NODE_TYPES],
    ideas: [
      "Not sure which one to take? Start with OpenRouter, because one key opens many models and some are free.",
      "Try Groq when speed matters most. It runs open models very fast.",
      "Use the provider you already have an account with, and compare it with a second one before you pay for more.",
    ],
    goodToKnow: [
      "Every AI step has instructions, a prompt, a model, a creativity setting and a longest answer.",
      "Every AI step can answer as JSON. The next steps can then use each field alone.",
      "Keys are encrypted before they are saved and are never shown again.",
      OWN_KEY,
    ],
    limits: [
      TEXT_ONLY,
      NO_MEMORY,
      "AI steps are not agents. They do not call tools or browse the web. You decide the order of the steps.",
    ],
    related: ["openrouter", "gemini", "claude"],
  },
];

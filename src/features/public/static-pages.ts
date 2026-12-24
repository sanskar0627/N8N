import { AI_NODE_TYPES } from "@/features/executions/components/ai-node/config";
import { automations } from "./automations/library";
import { integrations } from "./integrations/library";

export const PAGE_TEXTS = {
  overview: {
    path: "/workflow-automation",
    heading: "What is M9M?",
    title: "What is M9M? Visual workflow automation",
    description: `M9M is a visual workflow automation app. Connect forms, payments, chat, code and ${AI_NODE_TYPES.length} AI providers with your own keys. What it does, costs and lacks.`,
  },
  automations: {
    path: "/automations",
    heading: "Ready-made workflow automations",
    title: "Free workflow automation templates",
    description: `${automations.length} ready-made workflows for Slack, Discord, Telegram, Notion, Stripe, Shopify and AI. See every step and setting, and download the file for free.`,
  },
  integrations: {
    path: "/integrations",
    heading: "Apps and AI providers M9M works with",
    title: "Integrations: apps and AI providers",
    description: `The ${integrations.length} guides to what M9M connects with: what each app can do in a workflow, which key you need, where to get it, and what is not possible.`,
  },
  comparison: {
    path: "/n8n-alternative",
    heading: "M9M as an n8n alternative: an honest comparison",
    title: "n8n alternative for small projects: M9M compared",
    description:
      "M9M and n8n side by side: license, hosting, AI, code and limits. When n8n is the better choice, and short notes on Zapier, Make and Activepieces.",
  },
} as const;

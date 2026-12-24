import {
  FREE_RUN_HISTORY_DAYS,
  FREE_SCHEDULE_LIMIT,
  FREE_WORKFLOW_LIMIT,
} from "@/config/constants";
import { type PublicPage, publicPages } from "@/features/public/pages";
import { absoluteUrl, REPOSITORY_URL } from "@/lib/site";

const OTHER_PAGES: Record<string, { title: string; description: string }> = {
  "/architecture": {
    title: "How M9M works inside",
    description: "Animated drawing of the system, with links to the code.",
  },
  "/signup": { title: "Sign up", description: "Create a free account." },
  "/login": { title: "Log in", description: "Open your workflows." },
  "/privacy": {
    title: "Privacy",
    description: "What is stored, for how long, and how to delete it.",
  },
};

const describePage = ({ path, ...page }: PublicPage) => {
  const { title = path, description } = { ...page, ...OTHER_PAGES[path] };
  const link = `- [${title}](${absoluteUrl(path)})`;
  return description ? `${link}: ${description}` : link;
};

export const getLlmsText = () => `# M9M

> M9M is a visual workflow builder that runs in the browser. You draw steps on a canvas, connect AI models and apps, and run the workflow by hand, on a schedule or when something happens.

M9M is a side project by Sanskar Shukla (https://sanskarshukla.com). The source code is on GitHub: ${REPOSITORY_URL}

- Starts: a click, a schedule, a webhook, a failed workflow, Telegram, Google Forms, Typeform, RSS, Stripe, Shopify, GitHub, GitLab
- AI models: Gemini, Anthropic Claude, OpenAI, Groq, Mistral, DeepSeek, xAI, OpenRouter, each with your own API key
- Steps: HTTP request, write text, condition, wait, Discord, Slack, Telegram, email through Resend, GitHub issue, Notion, Airtable
- Free plan: ${FREE_WORKFLOW_LIMIT} workflows, ${FREE_SCHEDULE_LIMIT} active schedules, ${FREE_RUN_HISTORY_DAYS} days of run history
- Saved API keys and webhook links are encrypted
- You can run your own copy with Docker

## Pages

${publicPages.map(describePage).join("\n")}
`;

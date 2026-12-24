import {
  FREE_RUN_HISTORY_DAYS,
  FREE_SCHEDULE_LIMIT,
  FREE_WORKFLOW_LIMIT,
} from "@/config/constants";
import { AI_NODE_TYPES } from "@/features/executions/components/ai-node/config";
import { WAIT_CONFIG } from "@/features/executions/components/wait/config";

export const CHECKED_AT = { date: "2026-12-24", label: "24 December 2026" };

export const SOURCE_CODE_URL = "https://github.com/sanskar0627/N8N";
export const N8N_PRICING_URL = "https://n8n.io/pricing/";
export const N8N_LICENSE_URL =
  "https://github.com/n8n-io/n8n/blob/master/LICENSE.md";

export const FREE_PLAN_TEXT = `${FREE_WORKFLOW_LIMIT} workflows, ${FREE_SCHEDULE_LIMIT} active schedules and ${FREE_RUN_HISTORY_DAYS} days of run history`;

export const COMPARISON_ROWS: Array<{
  topic: string;
  m9m: string;
  n8n: string;
}> = [
  {
    topic: "Who makes it",
    m9m: "A side project by one developer.",
    n8n: "A company with a large community and paid support on higher plans.",
  },
  {
    topic: "Source code and license",
    m9m: "The source code is public on GitHub.",
    n8n: "The source code is public too, under a license that n8n calls fair-code. You may use it inside your own business or for personal projects. Some features need an Enterprise License.",
  },
  {
    topic: "Free to use",
    m9m: `Hosted free plan with ${FREE_PLAN_TEXT}.`,
    n8n: "The Community Edition is free when you host it yourself. The cloud version has a free trial without a card.",
  },
  {
    topic: "Paid cloud plan",
    m9m: "This comparison covers the free plan only.",
    n8n: "Starter costs 20 euros a month when billed yearly. It includes 2,500 workflow runs, with unlimited users and workflows.",
  },
  {
    topic: "How use is counted",
    m9m: "By the number of workflows and active schedules. Runs are not counted.",
    n8n: "By whole workflow runs, not by single steps.",
  },
  {
    topic: "Apps",
    m9m: "A short list of apps, plus webhooks and HTTP requests.",
    n8n: "Far more apps, and many workflows shared by its community.",
  },
  {
    topic: "AI",
    m9m: `${AI_NODE_TYPES.length} AI providers with your own keys. Text in, text or JSON out. No agents.`,
    n8n: "AI steps, AI agents and MCP.",
  },
  {
    topic: "Your own code",
    m9m: "No code step.",
    n8n: "Code steps in JavaScript and Python.",
  },
  {
    topic: "Storing data",
    m9m: "No tables of its own. Send data to Airtable or Notion.",
    n8n: "Built-in data tables.",
  },
  {
    topic: "When a step fails",
    m9m: "The run stops and shows the reason. You can start another workflow when it fails.",
    n8n: "A step can try again by itself. You can also start another workflow when a run fails.",
  },
  {
    topic: "Working as a team",
    m9m: "One person for each account. No sharing and no version history.",
    n8n: "Made for teams, with shared projects and version control on some plans.",
  },
];

export const M9M_GAPS = [
  "No AI agents. AI steps answer one prompt and do not use tools.",
  "No code step. You work with text, values, conditions and web requests.",
  "No large app list. Popular tools such as Google Sheets, Gmail and HubSpot have no step.",
  "No loop step. One step handles one item at a time.",
  "No teams, no sharing and no version history. You can download a workflow as a file to keep a copy.",
  `No long pauses. The Wait step stops at ${WAIT_CONFIG.maxSeconds} seconds.`,
  "No support team and no promise that the service is always up.",
];

export const OTHER_TOOLS = [
  {
    name: "Zapier",
    text: "A hosted service with thousands of apps. Choose it when the app you need is rare, or when nobody on your team wants to touch technical settings. It is not something you run on your own server.",
    url: "https://zapier.com/pricing",
  },
  {
    name: "Make",
    text: "A hosted service with a visual canvas and many apps. Choose it when you like to see your workflow as a drawing and need more apps than M9M has.",
    url: "https://www.make.com/en/pricing",
  },
  {
    name: "Activepieces",
    text: "A tool you can use in the cloud or on your own server. Its community edition has an MIT license, and the enterprise parts have a commercial one. Choose it when an open source license and a larger app list matter to you.",
    url: "https://www.activepieces.com/pricing",
  },
];

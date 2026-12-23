export const NOTION_CONFIG = {
  icon: "/logos/notion.svg",
  outputField: "pageUrl",
  contentMax: 100_000,
  setupSteps: [
    "Open app.notion.com/developers/connections and choose Internal connections",
    "Press Create a new connection, give it a name and pick your workspace",
    "On the Configuration tab, copy the API token and add it here",
    "In Notion, open your database as a full page, press the ••• menu at the top right, then Connections, then Add connection, and pick the one you made",
  ],
} as const;

export const SHARE_STEPS = [
  "In Notion, open the database you want to use as a full page",
  "Press the ••• menu at the top right, then Connections",
  "Press Add connection and pick the one whose token you added here",
  "Come back and press Look again. New databases can take a minute to show up",
] as const;

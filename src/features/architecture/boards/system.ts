import type { Board } from "../types";

export const systemBoard: Board = {
  id: "system",
  width: 1560,
  height: 1053,
  zones: [
    {
      id: "server",
      x: 430,
      y: 47,
      w: 790,
      h: 971,
      label: "One Next.js server, in Docker on my own VM",
    },
    {
      id: "run-engine",
      x: 742,
      y: 573,
      w: 456,
      h: 271,
      label: "",
      dashed: true,
    },
  ],
  nodes: [
    {
      id: "browser",
      x: 36,
      y: 105,
      w: 224,
      h: 150,
      title: "Browser",
      lines: ["the drawing board,", "made with React Flow"],
      tone: "blue",
      about:
        "The editor. People drag steps onto a canvas and join them with lines. It also shows a run live, step by step.",
      choice: {
        picked: "React Flow",
        over: "my own canvas",
        reason:
          "Dragging, zooming and connecting boxes well takes months to build. React Flow is made for exactly this.",
      },
      file: "src/features/editor",
    },
    {
      id: "apps",
      x: 36,
      y: 459,
      w: 224,
      h: 140,
      title: "Other apps",
      lines: ["tell M9M something", "just happened"],
      logos: ["shopify", "stripe", "github", "telegram", "typeform"],
      tone: "violet",
      about:
        "Shopify, Stripe, GitHub, GitLab, Telegram, Typeform, Google Forms, or anything that can call a link.",
      choice: {
        picked: "Webhooks",
        over: "ask each app every minute",
        reason:
          "Most of the questions would come back empty, and events would arrive late.",
      },
      file: "src/app/api/webhooks",
    },
    {
      id: "sentry",
      x: 36,
      y: 847,
      w: 224,
      h: 104,
      title: "Sentry",
      lines: ["emails me when", "something breaks"],
      tone: "grey",
      about:
        "Collects errors from the server and the browser, without the data inside people's workflows.",
      choice: {
        picked: "Sentry",
        over: "read log files",
        reason:
          "It groups the same error together, shows the line of code and sends an email.",
      },
      file: "src/lib/sentry-options.ts",
    },
    {
      id: "caddy",
      x: 326,
      y: 105,
      w: 62,
      h: 517,
      title: "Caddy, https",
      shape: "upright",
      tone: "grey",
      about:
        "The reverse proxy. It handles the https certificate and passes requests to the container.",
      choice: {
        picked: "Caddy",
        over: "Nginx",
        reason:
          "Nginx is just as good, but I would have to set up and renew the https certificate myself. Caddy does that alone.",
      },
      file: "scripts/deploy.sh",
    },
    {
      id: "api",
      x: 462,
      y: 105,
      w: 224,
      h: 116,
      title: "API",
      lines: ["tRPC, checks", "who is asking"],
      tone: "orange",
      about:
        "Every action in the app goes through one typed API. Each call checks the session and only touches rows the person owns.",
      choice: {
        picked: "tRPC",
        over: "REST or GraphQL",
        reason:
          "Only my own website uses this API. With tRPC a changed field breaks the build, not the page.",
      },
      file: "src/trpc/init.ts",
    },
    {
      id: "live",
      x: 462,
      y: 297,
      w: 224,
      h: 104,
      title: "Live stream",
      lines: ["server-sent events"],
      tone: "orange",
      about:
        "One open connection for each workflow on screen. The server pushes every status change through it.",
      choice: {
        picked: "Server-sent events",
        over: "WebSockets",
        reason:
          "The page only listens. For one direction, a plain http answer that stays open is enough.",
      },
      file: "src/app/api/workflows/[workflowId]/status/route.ts",
    },
    {
      id: "doors",
      x: 462,
      y: 475,
      w: 224,
      h: 126,
      title: "Webhook doors",
      lines: ["check the signature,", "then answer fast"],
      tone: "orange",
      about:
        "One address per service. Each one proves who sent the event before it starts anything.",
      choice: {
        picked: "One door per service",
        over: "one door for all",
        reason:
          "Each service signs its messages in its own way. The shared rules are still written only once.",
      },
      file: "src/features/triggers/server/trigger-receiver.ts",
    },
    {
      id: "clock",
      x: 462,
      y: 690,
      w: 224,
      h: 116,
      title: "Scheduler",
      lines: ["one timer for", "cron and RSS"],
      tone: "orange",
      about:
        "Knows when every schedule is due next and sleeps until then. It lives inside the server, so there is nothing extra to run.",
      choice: {
        picked: "A timer inside the app",
        over: "Linux cron or an outside service",
        reason:
          "It has to know about time zones, plans and changes people make in the app, and it is one less thing to run.",
      },
      file: "src/features/triggers/lib/scheduler.ts",
    },
    {
      id: "start",
      x: 768,
      y: 381,
      w: 184,
      h: 116,
      title: "Start a run",
      lines: ["one event,", "one run"],
      tone: "yellow",
      about:
        "The single way into the engine. A button, a webhook and a clock all end up here.",
      choice: {
        picked: "One door for every run",
        over: "three separate paths",
        reason:
          "Limits and the rule against duplicates are written once and can't be forgotten.",
      },
      file: "src/features/executions/lib/start-workflow.ts",
    },
    {
      id: "bus",
      x: 768,
      y: 178,
      w: 184,
      h: 100,
      title: "Status bus",
      lines: ["in memory"],
      tone: "yellow",
      about:
        "The engine shouts what happens, and open browsers listen. It also remembers the latest runs, so a page opened late can catch up.",
      choice: {
        picked: "The server's own memory",
        over: "Redis",
        reason:
          "With one server, Redis would be a trip over the network to talk to myself. With two servers I would need it.",
      },
      file: "src/features/executions/lib/status-bus.ts",
    },
    {
      id: "engine",
      x: 768,
      y: 632,
      w: 184,
      h: 132,
      title: "Engine",
      lines: ["finds the steps", "that are ready"],
      tone: "yellow",
      about:
        "Reads the drawing as a graph and works out what can run now, what has to wait and what gets skipped.",
      choice: {
        picked: "My own engine",
        over: "Temporal or Inngest",
        reason:
          "They can continue a run after a crash, which mine can't. But they are a whole system to run, and my rules fit in a few hundred lines.",
      },
      file: "src/features/executions/lib/run-steps.ts",
    },
    {
      id: "steps",
      x: 1012,
      y: 592,
      w: 170,
      h: 200,
      title: "Steps",
      shape: "lanes",
      tone: "yellow",
      about:
        "Up to 5 steps of a run work at the same time. Every step type is one small function with the same shape.",
      choice: {
        picked: "One small function per step",
        over: "one big function with many cases",
        reason:
          "A new step is a new file. Nothing that already works has to be touched.",
      },
      file: "src/features/executions/lib/executor-registry.ts",
    },
    {
      id: "vault",
      x: 1020,
      y: 178,
      w: 162,
      h: 116,
      title: "Lock",
      lines: ["AES-256-GCM"],
      tone: "red",
      about:
        "Encrypts keys before they are saved and opens them only while a step runs. The encryption key is never in the database.",
      choice: {
        picked: "Encryption in the app",
        over: "just trust the database",
        reason: "If the database leaks, the keys in it are still locked.",
      },
      file: "src/lib/encryption.ts",
    },
    {
      id: "limits",
      x: 768,
      y: 892,
      w: 184,
      h: 86,
      title: "Limits",
      lines: ["fair for everyone"],
      tone: "red",
      about:
        "Caps on runs, steps, time and memory for each person, so one busy account can't slow down the rest.",
      choice: {
        picked: "Limits for each person",
        over: "one limit for everybody",
        reason:
          "One busy person would use it all up, and everyone else would wait.",
      },
      file: "src/features/executions/lib/run-slots.ts",
    },
    {
      id: "guard",
      x: 1012,
      y: 892,
      w: 170,
      h: 86,
      title: "Safe fetch",
      lines: ["no inside doors"],
      tone: "red",
      about:
        "Checks where an address really leads before calling it, so nobody can use M9M to reach private machines.",
      choice: {
        picked: "Checking the real address",
        over: "block words like localhost",
        reason:
          "The same address can be written in endless ways. Where it leads can't be disguised.",
      },
      file: "src/features/executions/lib/safe-http-url.ts",
    },
    {
      id: "db",
      x: 1306,
      y: 101,
      w: 220,
      h: 230,
      title: "Postgres",
      lines: ["hosted by Neon", "", "workflows, runs,", "locked keys, people"],
      shape: "database",
      tone: "green",
      about:
        "The one place that has to survive a restart. Everything else can be rebuilt from it.",
      choice: {
        picked: "Postgres",
        over: "MongoDB",
        reason:
          "I need transactions, unique rules and rows that belong together. Where I want freedom, Postgres stores JSON too.",
      },
      file: "prisma/schema.prisma",
    },
    {
      id: "ai",
      x: 1306,
      y: 470,
      w: 220,
      h: 116,
      title: "AI models",
      lines: ["8 providers"],
      logos: ["openrouter", "gemini", "anthropic", "openai", "groq"],
      tone: "violet",
      about:
        "OpenRouter, Gemini, Claude, OpenAI, Groq, Mistral, DeepSeek and Grok behind one shared step.",
      choice: {
        picked: "One step for 8 providers",
        over: "one step per provider",
        reason:
          "The settings are the same. You can change the provider without building the step again.",
      },
      file: "src/features/ai/providers.ts",
    },
    {
      id: "services",
      x: 1306,
      y: 662,
      w: 220,
      h: 116,
      title: "Work apps",
      lines: ["send, create, post"],
      logos: ["slack", "discord", "notion", "airtable", "telegram"],
      tone: "violet",
      about:
        "Slack, Discord, Telegram, email, Notion, Airtable and GitHub issues.",
      choice: {
        picked: "Each person's own key",
        over: "one shared account",
        reason:
          "Messages come from the person's own workspace, and they can take the access back at any time.",
      },
      file: "src/features/executions/components",
    },
    {
      id: "web",
      x: 1306,
      y: 880,
      w: 220,
      h: 104,
      title: "Any website",
      lines: ["the HTTP Request step"],
      tone: "violet",
      about: "Any public API. This is how M9M reaches apps it has no step for.",
      choice: {
        picked: "A general HTTP step",
        over: "only ready-made steps",
        reason:
          "I can't build a step for every app. With this one, any app with an API works.",
      },
      file: "src/features/executions/components/http-request/executor.ts",
    },
  ],
  edges: [
    {
      id: "ask",
      from: ["browser", "right", 0.32],
      to: ["caddy", "left", 0.11],
    },
    { id: "ask-api", from: ["caddy", "right", 0.12], to: ["api", "left", 0.4] },
    {
      id: "live-caddy",
      from: ["live", "left", 0.5],
      to: ["caddy", "right", 0.49],
    },
    {
      id: "live-browser",
      from: ["caddy", "left", 0.27],
      to: ["browser", "right", 0.8],
    },
    { id: "event", from: ["apps", "right", 0.5], to: ["caddy", "left", 0.84] },
    {
      id: "event-door",
      from: ["caddy", "right", 0.86],
      to: ["doors", "left", 0.5],
    },
    { id: "api-db", from: ["api", "right", 0.2], to: ["db", "left", 0.12] },
    {
      id: "api-start",
      from: ["api", "right", 0.75],
      to: ["start", "left", 0.22],
    },
    {
      id: "api-lock",
      quiet: true,
      from: ["api", "right", 0.47],
      to: ["vault", "top", 0.3],
    },
    { id: "door-start", from: ["doors", "right"], to: ["start", "left", 0.55] },
    {
      id: "clock-start",
      from: ["clock", "right", 0.3],
      to: ["start", "left", 0.85],
    },
    {
      id: "db-clock",
      quiet: true,
      from: ["db", "left", 0.62],
      to: ["clock", "right", 0.75],
    },
    {
      id: "start-db",
      from: ["start", "right", 0.45],
      to: ["db", "left", 0.75],
    },
    { id: "start-engine", from: ["start", "bottom"], to: ["engine", "top"] },
    { id: "engine-steps", from: ["engine", "right"], to: ["steps", "left"] },
    { id: "limits-engine", from: ["limits", "top"], to: ["engine", "bottom"] },
    { id: "steps-bus", from: ["steps", "top", 0.2], to: ["bus", "right", 0.7] },
    { id: "bus-live", from: ["bus", "left", 0.6], to: ["live", "right", 0.4] },
    { id: "lock-db", from: ["vault", "right", 0.4], to: ["db", "left", 0.42] },
    { id: "lock-steps", from: ["vault", "bottom"], to: ["steps", "top", 0.6] },
    { id: "steps-db", from: ["steps", "right", 0.1], to: ["db", "left", 0.9] },
    { id: "steps-ai", from: ["steps", "right", 0.35], to: ["ai", "left"] },
    {
      id: "steps-services",
      from: ["steps", "right", 0.65],
      to: ["services", "left"],
    },
    { id: "steps-guard", from: ["steps", "bottom"], to: ["guard", "top"] },
    { id: "guard-web", from: ["guard", "right"], to: ["web", "left"] },
    {
      id: "server-sentry",
      from: ["server", "left", 0.887],
      to: ["sentry", "right"],
    },
  ],
};

<p align="center">
  <img src="public/logo/logo.png" alt="M9M" width="120">
</p>

<h1 align="center">M9M</h1>

<p align="center">
  AI workflow automation platform. Design flows on a visual canvas, connect models and tools, keep credentials in a vault, and inspect every run.
</p>

<p align="center">
  <a href="https://m9m.sanskarshukla.com"><strong>Live Demo →</strong></a>
</p>

<p align="center">
  <a href="https://m9m.sanskarshukla.com"><img src="https://img.shields.io/badge/live-m9m.sanskarshukla.com-orange?style=flat-square" alt="Live"></a>
  <img src="https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=nextdotjs" alt="Next.js">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="MIT">
</p>

<p align="center">
  <a href="#key-capabilities">Capabilities</a> ·
  <a href="#integrations">Integrations</a> ·
  <a href="#tech-stack">Stack</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-a-run-works">How it works</a> ·
  <a href="#project-structure">Structure</a>
</p>

---

## Key capabilities

- **Visual workflow builder** — Drag nodes onto a React Flow canvas, connect them, and run. Triggers and actions live on the same graph.
- **Model flexibility** — Gemini, Anthropic Claude, and any model on OpenRouter, including OpenAI's. Switch providers without rewriting the flow.
- **Two ways to run** — With Inngest keys, manual runs are queued with steps and retries. Without them, runs happen inside the app. Every run is kept in the execution history either way.
- **Credentials vault** — API keys and webhook URLs are encrypted at rest and selected per node. They never appear in node parameters.
- **Live node status** — Real-time execution feedback in the editor as each node runs, plus a redacted output record under Executions.
- **Safe HTTP by default** — The HTTP Request node blocks private networks, metadata hosts, hop-by-hop headers, and oversized responses.
- **Auth and billing** — Email/password, Google, and GitHub sign-in via Better Auth. Free plan limited to 3 workflows; Pro billed through Polar.

## Integrations

| Category | Nodes |
| --- | --- |
| **Triggers** | Manual, Schedule, Webhook, GitHub, Google Forms, Stripe |
| **AI Models** | Gemini, Anthropic Claude, OpenAI and others (via OpenRouter) |
| **Tools** | HTTP Request |
| **Decisions** | Condition (continue on Yes or No) |
| **Messaging** | Discord, Slack, Telegram, Email (via Resend) |

## Tech stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 16 (App Router, Turbopack) |
| **Language** | TypeScript 5 |
| **Database** | PostgreSQL on Neon, Prisma 7 ORM |
| **Canvas** | React Flow (@xyflow/react) |
| **Background jobs** | Inngest v3 (optional) |
| **Auth** | Better Auth (email + OAuth) |
| **Billing** | Polar |
| **API** | tRPC v11 with superjson |
| **Styling** | Tailwind CSS, shadcn/ui |
| **Linting** | Biome |

## Quick start

Requires **Node.js 20.12+** (22 recommended) and a **PostgreSQL** database ([Neon](https://neon.tech) works well).

```bash
git clone https://github.com/sanskar0627/N8N.git
cd N8N
npm install
```

Copy the example settings and fill in the required ones (see [Configuration](#configuration)), then create the tables and start the app:

```bash
cp .env.example .env
npx prisma db push
npm run dev:all
```

- App: [http://localhost:3000](http://localhost:3000)
- Inngest: [http://localhost:8288](http://localhost:8288)

`npm run dev:all` starts Next.js and the Inngest dev server together via mprocs. You can also run them separately with `npm run dev` and `npm run inngest:dev`.

### Run everything in Docker

No accounts or keys needed. This starts the app and its own database, separate from anything else on your machine:

```bash
docker compose -f docker-compose.local.yml up --build
```

Open [http://localhost:3969](http://localhost:3969). Use `M9M_PORT` and `M9M_DB_PORT` to change the ports, and add `down -v` instead of `up --build` to remove it all.

## Configuration

[`.env.example`](.env.example) lists every setting. These four are required:

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Long random string that signs sessions |
| `BETTER_AUTH_URL` | The address people open in the browser. Sign-in is refused from any other address |
| `ENCRYPTION_KEY` | Encrypts saved credentials. Keep a copy: values saved with one key cannot be read with another |

Google and GitHub sign-in, Polar billing, and Inngest are switched on by setting their keys. Without `POLAR_ACCESS_TOKEN`, every account stays on the free plan.

AI provider keys and webhook URLs are stored in the in-app credentials vault, not in `.env`.

## How a run works

1. A trigger starts execution: a click, a schedule, a webhook, GitHub, a Google Form, or Stripe. Schedules run inside the app, need no extra service, and catch up on a run missed by up to 15 minutes.
2. Nodes execute in topological order with a 60s timeout per node.
3. Each node writes into a shared context using Handlebars templates (`{{myRequest.httpResponse.data}}`).
4. A Condition sends the run down its Yes or No path. Steps on the other path are marked as skipped, and a step where both paths meet runs once.
5. The final context is redacted (secrets stripped) and stored on the Execution record.

Individual nodes can also be tested directly from the editor without running the full workflow.

## Deployment

```bash
docker build -t m9m .
docker run --env-file .env -p 3000:3000 m9m
```

`docker run --env-file` keeps quotes as part of the value, so leave them out of `.env`.

- Apply schema changes with `npx prisma db push` before starting a new version.
- `GET /api/health` answers while the server is up. `GET /api/health?db=1` also checks the database and returns 503 when it cannot be reached.
- Behind a reverse proxy, forward `X-Forwarded-For` so sign-in attempts are limited per visitor. If the proxy has a public address, such as a CDN, add its ranges to `TRUSTED_PROXIES`.
- For real payments set `POLAR_SERVER=production` and `POLAR_PRO_PRODUCT_ID`.

## Project structure

```
prisma/                 Schema and migrations
public/                 Logos and integration icons
src/app/                App Router pages, API routes, webhooks
src/components/         Shared UI, sidebar, React Flow primitives
src/features/
  auth/                 Login and signup
  credentials/          Encrypted credential vault
  editor/               Canvas, header, execute / test
  executions/           Node executors, HTTP safety, run history
  triggers/             Manual, schedule, webhook, GitHub, Google Forms, Stripe
  subscriptions/        Polar billing
  workflows/            Workflow CRUD and tRPC routers
src/inngest/            Durable functions
src/lib/                Auth, database, Polar, encryption helpers
src/trpc/               tRPC router and React Query client
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server (Turbopack) |
| `npm run inngest:dev` | Local Inngest dev server |
| `npm run dev:all` | Both via mprocs |
| `npm run build` / `npm start` | Production build and start |
| `npm run lint` / `npm run format` | Biome linter and formatter |
| `npm run typecheck` | TypeScript check |
| `npm test` | Node test runner |

## License

MIT

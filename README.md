<p align="center">
  <img src="public/logo/logo.png" alt="M9M" width="120">
</p>

<h1 align="center">M9M</h1>

<p align="center">
  AI workflow automation platform. Design flows on a visual canvas, connect models and tools, keep credentials in a vault, and inspect every run.
</p>

<p align="center">
  <a href="https://m9m.sanskarshukla.com"><strong>Try it live</strong></a> ·
  <a href="docs/m9m-demo.mp4"><strong>Watch the video</strong></a> ·
  <a href="https://m9m.sanskarshukla.com/architecture"><strong>See how it is built</strong></a>
</p>

<p align="center">
  <a href="docs/m9m-demo.mp4"><img src="docs/m9m-demo.gif" alt="M9M runs a workflow live: ten steps check the space station, the weather and earthquakes, then write a report" width="880"></a>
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

- **Visual workflow builder.** Drag nodes onto a React Flow canvas, connect them, and run. Triggers and actions live on the same graph.
- **Model flexibility.** Gemini, Anthropic Claude, OpenAI, Groq, Mistral, DeepSeek, xAI, and hundreds of models through OpenRouter. Switch providers without rewriting the flow.
- **Its own engine.** Runs happen inside the app: up to five steps at the same time, Yes and No paths, and a clear reason when something fails. With Inngest keys, manual runs can be queued with retries instead.
- **Starts by itself.** Twelve triggers: schedules, webhooks, forms, payments, chat messages, new feed items and more. The same event never starts a workflow twice.
- **Credentials vault.** API keys and webhook URLs are encrypted at rest and selected per node. They never appear in node parameters.
- **Live node status.** Real-time execution feedback in the editor as each node runs, plus a redacted output record under Executions.
- **Safe HTTP by default.** The HTTP Request node blocks private networks, metadata hosts, hop-by-hop headers, and oversized responses.
- **Auth and billing.** Email/password, Google, and GitHub sign-in via Better Auth. The free plan holds 3 workflows. Every account can switch on Pro free for 30 days, with no card. After that Pro is billed through Polar.

## Integrations

| Category | Nodes |
| --- | --- |
| **Triggers** | Manual, Schedule, Webhook, Workflow failed, Telegram message, Google Forms, Typeform, RSS feed, Stripe, Shopify, GitHub, GitLab |
| **AI Models** | Gemini, Anthropic Claude, OpenAI, Groq, Mistral, DeepSeek, xAI and OpenRouter |
| **Data** | HTTP Request, Write text |
| **Decisions and waiting** | Condition (continue on Yes or No), Wait (up to 50 seconds) |
| **Messaging** | Discord, Slack, Telegram, Email (via Resend) |
| **Work apps** | GitHub issue, Notion, Airtable |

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

`OWNER_EMAILS` is optional: a comma-separated list of addresses that get Pro without paying, such as `me@example.com,partner@example.com`. It only counts once the address is verified on the account, which happens when you sign in with Google or GitHub. An account made with an email and password stays on its normal plan.

| | Free | Pro |
| --- | --- | --- |
| **Workflows** | 3 | Unlimited |
| **Schedules running at once** | 5 | 50 |
| **Run history** | 30 days | 90 days |

Older runs are deleted in small batches by the app itself. When someone leaves Pro, the 5 schedules they turned on first keep running and the rest are paused until they upgrade again. If the plan cannot be confirmed, nobody is paused and the 90 days apply.

AI provider keys and webhook URLs are stored in the in-app credentials vault, not in `.env`.

## How a run works

1. A trigger starts execution: a click, a schedule, a webhook, a message, a form, a payment, a new feed item, or another workflow that failed. Schedules and feed checks run inside the app, need no extra service, and catch up on a run missed by up to 15 minutes.
2. Nodes execute in topological order with a 60s timeout per node.
3. Each node writes into a shared context using Handlebars templates (`{{myRequest.httpResponse.data}}`).
4. A Condition sends the run down its Yes or No path. Steps on the other path are marked as skipped, and a step where both paths meet runs once.
5. The final context is redacted (secrets stripped) and stored on the Execution record.

Individual nodes can also be tested directly from the editor without running the full workflow.

## How it works inside

Open [/architecture](https://m9m.sanskarshukla.com/architecture) for an animated drawing of the whole system: nine short stories in 50 steps. Each step says what happens, why it was built that way, why not the obvious alternative, and links to the code.

## Share and back up workflows

**Download** saves a workflow as a file without its credentials. **New workflow → Import from file** adds one or more of them to any account. Six ready-made examples are in [`showcase/`](showcase/README.md).

## Deployment

```bash
docker build -t m9m .
docker run --env-file .env -p 3000:3000 m9m
```

`docker run --env-file` keeps quotes as part of the value, so leave them out of `.env`.

- Every push to `main` runs the tests. If they pass, GitHub builds the image, stores it on ghcr.io and tells the server to start it (`.github/workflows/deploy.yml`). The server only runs `scripts/deploy.sh`, installed as `/usr/local/bin/m9m-deploy`: it downloads the image, backs up the database, updates its structure, starts the new version and goes back to the old one if the new one is not healthy.
- The key that GitHub uses can only start that script. Its settings are `DEPLOY_KEY`, `DEPLOY_HOST` and `DEPLOY_KNOWN_HOSTS` in the `production` environment. Pause updates with `gh variable set AUTO_DEPLOY --body off`. After changing `scripts/deploy.sh`, copy it to the server again.
- After an update GitHub sends the addresses in `/sitemap.xml` to [IndexNow](https://www.indexnow.org), which Bing and other search engines read. It only does this for the live site, and a problem there never stops an update.
- `node scripts/check-pages.mjs http://localhost:3000` checks every public page of a running copy: status, title, description, canonical address and share image.
- `.github/workflows/check-site.yml` opens the live site about every ten minutes and reports an outage to Sentry. Every sign-in is reported there too, tagged `account_event`.
- Apply schema changes with `npx prisma db push` before starting a new version.
- `GET /api/health` answers while the server is up. `GET /api/health?db=1` also checks the database and returns 503 when it cannot be reached.
- The Telegram trigger registers itself with Telegram at `BETTER_AUTH_URL`, so that has to be a public https address.
- Behind a reverse proxy, forward `X-Forwarded-For` so sign-in attempts are limited per visitor. If the proxy has a public address, such as a CDN, add its ranges to `TRUSTED_PROXIES`.
- For real payments set `POLAR_SERVER=production` and `POLAR_PRO_PRODUCT_ID`.

## Project structure

```
prisma/                 Schema and migrations
showcase/               Example workflows to import
docs/                   The demo video
public/                 Logos and integration icons
scripts/                Deploy, site check and page check
src/app/                App Router pages, API routes, webhooks
src/components/         Shared UI, sidebar, React Flow primitives
src/features/
  auth/                 Login and signup
  architecture/         The animated page that explains the system
  credentials/          Encrypted credential vault
  editor/               Canvas, header, execute / test
  executions/           Node executors, HTTP safety, run history
  triggers/             All triggers, the scheduler and feed checks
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

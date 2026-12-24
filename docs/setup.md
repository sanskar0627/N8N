# Set up M9M

[Back to the README](../README.md)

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

[`.env.example`](../.env.example) lists every setting. These four are required:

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

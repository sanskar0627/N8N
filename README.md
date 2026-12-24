<div align="center">

<img src="public/logo/logo.png" alt="M9M" width="110">

# M9M

**Draw a job once. M9M does it every time.**

Connect your apps and AI models on a canvas, press Run, and watch every step live.

[**Try it live**](https://m9m.sanskarshukla.com) · [**Watch the video**](docs/m9m-demo.mp4) · [**See how it is built**](https://m9m.sanskarshukla.com/architecture)

<a href="docs/m9m-demo.mp4"><img src="docs/m9m-demo.gif" alt="M9M runs a workflow live: ten steps check the space station, the weather and earthquakes, then write a report" width="880"></a>

</div>

## What it does

- **Runs side by side:** Up to five steps at once, with Yes and No paths
- **Starts by itself:** 12 triggers, from a schedule to a Stripe payment
- **Never runs twice:** The same event starts a workflow only once
- **Keeps keys safe:** Encrypted with AES-256-GCM, never shown again

## Works with

<img src="docs/integrations.png" alt="Start from GitHub, GitLab, Shopify, Stripe, Typeform, Google Forms, Telegram or RSS. Think with Gemini, OpenAI, Claude, OpenRouter, Groq, Mistral, DeepSeek or xAI. Send to Slack, Discord, Telegram, email, GitHub, Notion or Airtable." width="880">

Any other app with an API works too, through webhooks and HTTP requests.

## How it is built

<a href="https://m9m.sanskarshukla.com/architecture"><img src="docs/architecture.png" alt="Drawing of the system: browser and other apps on the left, one Next.js server in the middle, Postgres, AI models and work apps on the right" width="880"></a>

[**Open the animated version**](https://m9m.sanskarshukla.com/architecture) to see what each part does, why it is there, and what I chose not to use.

![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![tRPC](https://img.shields.io/badge/tRPC-11-2596BE?style=flat-square&logo=trpc&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

## Run it yourself

You only need Docker. No accounts, no keys.

```bash
git clone https://github.com/sanskar0627/N8N.git
cd N8N
docker compose -f docker-compose.local.yml up --build
```

Then open [localhost:3969](http://localhost:3969).

## More

- [Set up for development](docs/setup.md)
- [Deploy to a server](docs/deployment.md)
- [Six ready-made workflows](showcase/README.md)

[MIT License](LICENSE), made by [Sanskar Shukla](https://sanskarshukla.com)

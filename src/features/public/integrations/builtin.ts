import { FREE_SCHEDULE_LIMIT } from "@/config/constants";
import { REQUEST_TIMEOUT } from "@/features/executions/components/http-request/timeout";
import { MAX_HTTP_RESPONSE_BYTES } from "@/features/executions/lib/limited-response";
import { MIN_INTERVAL_MINUTES } from "@/features/triggers/components/schedule-trigger/schema";
import { NodeType } from "@/generated/prisma/enums";
import type { IntegrationContent } from "./types";

export const BUILTIN_INTEGRATIONS: IntegrationContent[] = [
  {
    slug: "webhook",
    kind: "builtin",
    name: "Webhook",
    title: "What is a webhook trigger and how to use one",
    description:
      "A webhook trigger is a private link that starts a workflow when an app calls it. How it differs from polling, how to test it and keep it safe.",
    answer:
      "A webhook trigger is a private web address that starts a workflow when another app calls it. The app sends its data along, so the workflow runs at once and does not have to ask again and again whether something is new.",
    types: [NodeType.WEBHOOK_TRIGGER],
    ideas: [
      "Connect an app that is not on this list but can send webhooks.",
      "Save entries from the contact form on your own website.",
      "Get a message when a script or a backup has finished.",
    ],
    goodToKnow: [
      "Webhook or polling? With a webhook the other app tells you. With polling you look yourself every few minutes, which is what a schedule with an HTTP Request does. Take the webhook when the app offers one.",
      "It takes JSON, form data and plain text with POST, PUT or PATCH. GET works too, with values after the ? in the link.",
      "Send a test request shows you what arrives, without running the workflow.",
      "Add an Idempotency-Key header if the same message can arrive twice. Repeats with the same key run once.",
    ],
    limits: [
      "Up to 256 KB for each request and 120 requests a minute for each link.",
      "The app that calls gets a short confirmation, not the result of the workflow.",
      "Anyone with the link can start the workflow. If it leaks, make a new one and the old link stops at once.",
    ],
    related: ["http-request", "schedule", "telegram"],
  },
  {
    slug: "http-request",
    kind: "builtin",
    name: "HTTP Request",
    title: "Call any API from a workflow",
    description:
      "Use the HTTP Request step to get or send data with a web API. Methods, headers, saved keys, failed requests, limits and safety rules.",
    answer:
      "The HTTP Request step in M9M calls a web address and gives the answer to the next steps. It is the way to use a service that has an API but no step of its own in M9M.",
    types: [NodeType.HTTP_REQUEST],
    ideas: [
      "Get weather, exchange rates or public data that needs no key.",
      "Check that your website answers.",
      "Send data to a service that has a public API.",
    ],
    goodToKnow: [
      "It supports GET, POST, PUT, PATCH and DELETE, with your own headers and a JSON body.",
      "Save a key with Add key. It is encrypted, never shown again, and left out when you download the workflow.",
      "Turn on Keep going if the request fails when a missing answer should not stop the run. A Condition can then check ok.",
    ],
    limits: [
      `Answers can have up to ${MAX_HTTP_RESPONSE_BYTES / 1_048_576} MB, and you can wait up to ${REQUEST_TIMEOUT.maxSeconds} seconds for one.`,
      "Private and local network addresses are blocked for safety.",
      "It does not sign in with OAuth for you, and it is not made for downloading files.",
    ],
    related: ["webhook", "schedule", "ai-models"],
  },
  {
    slug: "schedule",
    kind: "builtin",
    name: "Schedule",
    title: "Run a workflow on a schedule",
    description:
      "Run workflows every few minutes, daily, on workdays, weekly or monthly, or with a cron expression. Time zones, limits and missed runs.",
    answer:
      "The Schedule trigger in M9M starts a workflow by itself at the times you choose: every few minutes, hourly, daily, on workdays, weekly or monthly. You can also write a cron expression for special cases.",
    types: [NodeType.SCHEDULE_TRIGGER],
    ideas: [
      "Send a digest every Monday morning.",
      "Check a website or an exchange rate and write only when it matters.",
      "Post a reminder in Slack on workdays.",
    ],
    goodToKnow: [
      "Every schedule has its own time zone, so 9:00 stays 9:00 when the clocks change.",
      `The shortest time between two runs is ${MIN_INTERVAL_MINUTES} minutes.`,
      "If the server restarts at the planned minute, M9M catches up on a run that was missed by up to 15 minutes.",
    ],
    limits: [
      `On the free plan, up to ${FREE_SCHEDULE_LIMIT} schedules and feeds together can be on at the same time.`,
      "It does not know public holidays.",
    ],
    related: ["http-request", "rss", "email"],
  },
];

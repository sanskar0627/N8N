import { isDeepStrictEqual } from "node:util";
import type Stripe from "stripe";
import {
  type GithubEventChoice,
  readGithubEvents,
} from "@/features/triggers/components/github-trigger/events";
import { buildGithubData } from "@/features/triggers/components/github-trigger/utils";
import { buildStripeInitialData } from "@/features/triggers/components/stripe-trigger/utils";
import { EXAMPLE_WEBHOOK_BODY } from "@/features/triggers/lib/example-events";
import { NodeType } from "@/generated/prisma/enums";

type EventData = Record<string, unknown>;

const googleForm = {
  formId: "example-form",
  formTitle: "Example form",
  responseId: "example-response",
  timestamp: "2026-01-15T09:30:00.000Z",
  respondentEmail: "ada@example.com",
  responses: { Name: "Ada Lovelace", Message: "Hello from M9M" },
};

const DEFAULT_STRIPE_EVENT = "checkout.session.completed";
const STRIPE_AMOUNT = 12_000;

const STRIPE_OBJECTS: Record<string, EventData> = {
  "checkout.session": {
    id: "cs_example",
    object: "checkout.session",
    amount_total: STRIPE_AMOUNT,
    currency: "usd",
    customer: "cus_example",
    customer_details: { name: "Ada Lovelace", email: "ada@example.com" },
  },
  payment_intent: {
    id: "pi_example",
    object: "payment_intent",
    amount: STRIPE_AMOUNT,
    currency: "usd",
    customer: "cus_example",
    receipt_email: "ada@example.com",
  },
  invoice: {
    id: "in_example",
    object: "invoice",
    amount_paid: STRIPE_AMOUNT,
    currency: "usd",
    customer: "cus_example",
    customer_name: "Ada Lovelace",
    customer_email: "ada@example.com",
  },
};

const PAYMENT_ERROR = {
  last_payment_error: {
    code: "card_declined",
    message: "Your card was declined.",
  },
};

const buildStripeExample = (eventType: string): EventData => {
  const kind = Object.keys(STRIPE_OBJECTS).find((name) =>
    eventType.startsWith(`${name}.`),
  );
  const object = STRIPE_OBJECTS[kind ?? "checkout.session"];
  return buildStripeInitialData({
    id: "evt_example",
    type: eventType,
    created: 1_768_469_400,
    livemode: false,
    data: {
      object:
        eventType === "payment_intent.payment_failed"
          ? { ...object, ...PAYMENT_ERROR }
          : object,
    },
  } as unknown as Stripe.Event);
};

const REPO_URL = "https://github.com/octocat/hello-world";
const repository = { full_name: "octocat/hello-world", html_url: REPO_URL };
const sender = { login: "octocat" };
const exampleIssue = {
  number: 12,
  title: "The login page is blank on phones",
  body: "Nothing shows up after I tap Log in on my phone.",
  html_url: `${REPO_URL}/issues/12`,
};

const GITHUB_EXAMPLES: Record<
  GithubEventChoice,
  { event: string; payload: EventData }
> = {
  push: {
    event: "push",
    payload: {
      ref: "refs/heads/main",
      compare: `${REPO_URL}/compare/main`,
      head_commit: { message: "Fix the login page" },
    },
  },
  pull_request: {
    event: "pull_request",
    payload: {
      action: "opened",
      pull_request: {
        number: 13,
        title: "Fix the login page on phones",
        body: "Shows the login form again on small screens.",
        html_url: `${REPO_URL}/pull/13`,
        head: { ref: "fix-login" },
      },
    },
  },
  issues: {
    event: "issues",
    payload: { action: "opened", issue: exampleIssue },
  },
  release: {
    event: "release",
    payload: {
      action: "published",
      release: {
        name: "Version 1.2",
        tag_name: "v1.2.0",
        body: "Faster pages and a fixed login form.",
        html_url: `${REPO_URL}/releases/tag/v1.2.0`,
        target_commitish: "main",
      },
    },
  },
  star: { event: "star", payload: { action: "created" } },
  comments: {
    event: "issue_comment",
    payload: {
      action: "created",
      issue: exampleIssue,
      comment: {
        body: "I see this too.",
        html_url: `${REPO_URL}/issues/12#issuecomment-1`,
      },
    },
  },
};

const buildGithubExample = (choice: GithubEventChoice): EventData => {
  const { event, payload } = GITHUB_EXAMPLES[choice];
  return buildGithubData(event, { ...payload, repository, sender });
};

const readFirstStripeEvent = (data: EventData) => {
  const [first] = Array.isArray(data.allowedEventTypes)
    ? data.allowedEventTypes
    : [];
  return typeof first === "string" ? first : DEFAULT_STRIPE_EVENT;
};

export const getExampleEvent = (
  type: string,
  nodeData: EventData = {},
): EventData => {
  switch (type) {
    case NodeType.GOOGLE_FORM_TRIGGER:
      return { googleForm: { ...googleForm, raw: { ...googleForm } } };
    case NodeType.STRIPE_TRIGGER:
      return buildStripeExample(readFirstStripeEvent(nodeData));
    case NodeType.GITHUB_TRIGGER:
      return buildGithubExample(readGithubEvents(nodeData.events)[0]);
    case NodeType.WEBHOOK_TRIGGER:
      return {
        webhook: {
          method: "POST",
          query: {},
          headers: { "content-type": "application/json" },
          body: { ...EXAMPLE_WEBHOOK_BODY },
        },
      };
    default:
      return {};
  }
};

const isKnownExample = (
  type: string,
  data: EventData,
  nodeData: EventData,
): boolean => isDeepStrictEqual(getExampleEvent(type, nodeData), data);

export const isExampleEvent = (type: string, data: EventData): boolean => {
  if (type === NodeType.STRIPE_TRIGGER) {
    const stripe = data.stripe as { eventId?: unknown } | undefined;
    return stripe?.eventId === "evt_example";
  }
  if (type === NodeType.GITHUB_TRIGGER) {
    return Object.keys(GITHUB_EXAMPLES).some((choice) =>
      isKnownExample(type, data, { events: [choice] }),
    );
  }
  return isKnownExample(type, data, {});
};

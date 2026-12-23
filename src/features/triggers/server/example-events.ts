import { isDeepStrictEqual } from "node:util";
import type Stripe from "stripe";
import {
  type GithubEventChoice,
  readGithubEvents,
} from "@/features/triggers/components/github-trigger/events";
import { buildGithubData } from "@/features/triggers/components/github-trigger/utils";
import {
  type GitlabEventChoice,
  readGitlabEvents,
} from "@/features/triggers/components/gitlab-trigger/events";
import { buildGitlabData } from "@/features/triggers/components/gitlab-trigger/utils";
import {
  readShopifyTopics,
  SHOPIFY_TOPICS,
  type ShopifyTopic,
} from "@/features/triggers/components/shopify-trigger/topics";
import { buildShopifyData } from "@/features/triggers/components/shopify-trigger/utils";
import { buildStripeInitialData } from "@/features/triggers/components/stripe-trigger/utils";
import { buildTypeformData } from "@/features/triggers/components/typeform-trigger/utils";
import { EXAMPLE_WEBHOOK_BODY } from "@/features/triggers/lib/example-events";
import { buildRssData } from "@/features/triggers/lib/feed/parse-feed";
import { NodeType } from "@/generated/prisma/enums";
import { buildFailureData } from "./failure-alerts";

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

const GITLAB_URL = "https://gitlab.com/example/website";
const gitlabBase = {
  user: { name: "Ada Lovelace", username: "ada" },
  project: { path_with_namespace: "example/website", web_url: GITLAB_URL },
};
const gitlabIssue = {
  iid: 12,
  title: "The login page is blank on phones",
  description: "Nothing shows up after I tap Log in on my phone.",
  url: `${GITLAB_URL}/-/issues/12`,
};

const GITLAB_EXAMPLES: Record<GitlabEventChoice, EventData> = {
  push: {
    object_kind: "push",
    ref: "refs/heads/main",
    checkout_sha: "a1b2c3",
    commits: [
      {
        id: "a1b2c3",
        message: "Fix the login page",
        url: `${GITLAB_URL}/-/commit/a1b2c3`,
      },
    ],
  },
  merge_request: {
    object_kind: "merge_request",
    object_attributes: {
      iid: 13,
      action: "open",
      title: "Fix the login page on phones",
      description: "Shows the login form again on small screens.",
      url: `${GITLAB_URL}/-/merge_requests/13`,
      source_branch: "fix-login",
    },
  },
  issue: {
    object_kind: "issue",
    object_attributes: { ...gitlabIssue, action: "open" },
  },
  pipeline: {
    object_kind: "pipeline",
    object_attributes: { id: 31, iid: 31, ref: "main", status: "failed" },
    commit: { message: "Fix the login page" },
  },
  tag: {
    object_kind: "tag_push",
    ref: "refs/tags/v1.2.0",
    message: "Faster pages and a fixed login form.",
    after: "a1b2c3",
  },
  comment: {
    object_kind: "note",
    object_attributes: {
      action: "create",
      note: "I see this too.",
      url: `${GITLAB_URL}/-/issues/12#note_1`,
    },
    issue: gitlabIssue,
  },
};

const buildGitlabExample = (choice: GitlabEventChoice): EventData =>
  buildGitlabData({ ...gitlabBase, ...GITLAB_EXAMPLES[choice] });

const EXAMPLE_SHOP = "example-shop.myshopify.com";
const shopifyCustomer = {
  id: 501,
  first_name: "Ada",
  last_name: "Lovelace",
  email: "ada@example.com",
};
const shopifyOrder = {
  id: 9001,
  name: "#1001",
  email: "ada@example.com",
  total_price: "49.90",
  currency: "USD",
  customer: shopifyCustomer,
  line_items: [
    { title: "T-shirt", variant_title: "Blue", quantity: 2, price: "19.95" },
    { title: "Mug", quantity: 1, price: "10.00" },
  ],
};
const shopifyProduct = {
  id: 301,
  title: "T-shirt",
  variants: [{ price: "19.95" }],
};

const SHOPIFY_EXAMPLES: Record<string, EventData> = {
  orders: shopifyOrder,
  refunds: {
    id: 701,
    order_id: shopifyOrder.id,
    transactions: [{ kind: "refund", amount: "10.00", currency: "USD" }],
    refund_line_items: [{ quantity: 1, line_item: { title: "Mug" } }],
  },
  customers: shopifyCustomer,
  products: shopifyProduct,
};

const buildShopifyExample = (topic: ShopifyTopic): EventData =>
  buildShopifyData(topic, EXAMPLE_SHOP, SHOPIFY_EXAMPLES[topic.split("/")[0]]);

const typeformExample = buildTypeformData({
  event_id: "example-event",
  event_type: "form_response",
  form_response: {
    form_id: "example",
    submitted_at: "2026-01-15T09:30:00Z",
    definition: {
      title: "Example form",
      fields: [
        { id: "name", title: "What's your name?" },
        { id: "email", title: "Your email" },
        { id: "message", title: "What can we do for you?" },
      ],
    },
    answers: [
      { type: "text", text: "Ada Lovelace", field: { id: "name" } },
      { type: "email", email: "ada@example.com", field: { id: "email" } },
      { type: "text", text: "Hello from M9M", field: { id: "message" } },
    ],
  },
});

const telegramExample = {
  telegram: {
    text: "Hello from M9M",
    chatId: "123456789",
    from: "Ada Lovelace",
    username: "ada",
    command: "",
    commandText: "",
    kind: "text",
    raw: { update_id: 1 },
  },
};

const rssExample = buildRssData(
  {
    key: "example",
    title: "Five small habits for better writing",
    link: "https://example.com/better-writing",
    summary: "Short sentences, plain words and a good night's sleep.",
    content: "Short sentences, plain words and a good night's sleep.",
    author: "Ada Lovelace",
    date: "2026-01-15T09:30:00.000Z",
  },
  "Example blog",
);

const buildFailureExample = (): EventData =>
  buildFailureData({
    workflowName: "Example workflow",
    error: "HTTP Request step: Request failed with status 500",
    step: "HTTP Request (getOrders)",
    executionId: "example",
    time: new Date("2026-01-15T09:30:00.000Z"),
  });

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
    case NodeType.GITLAB_TRIGGER:
      return buildGitlabExample(readGitlabEvents(nodeData.events)[0]);
    case NodeType.SHOPIFY_TRIGGER:
      return buildShopifyExample(readShopifyTopics(nodeData.events)[0]);
    case NodeType.TYPEFORM_TRIGGER:
      return typeformExample;
    case NodeType.TELEGRAM_TRIGGER:
      return telegramExample;
    case NodeType.RSS_TRIGGER:
      return rssExample;
    case NodeType.WORKFLOW_FAILED_TRIGGER:
      return buildFailureExample();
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
  if (type === NodeType.GITLAB_TRIGGER) {
    return Object.keys(GITLAB_EXAMPLES).some((choice) =>
      isKnownExample(type, data, { events: [choice] }),
    );
  }
  if (type === NodeType.SHOPIFY_TRIGGER) {
    return SHOPIFY_TOPICS.some(({ id }) =>
      isKnownExample(type, data, { events: [id] }),
    );
  }
  return isKnownExample(type, data, {});
};

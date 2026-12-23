import { NodeType } from "@/generated/prisma/enums";

export const EXAMPLE_WEBHOOK_BODY = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  message: "Hello from M9M",
};

const googleForm = {
  formId: "example-form",
  formTitle: "Example form",
  responseId: "example-response",
  timestamp: "2026-01-15T09:30:00.000Z",
  respondentEmail: "ada@example.com",
  responses: { Name: "Ada Lovelace", Message: "Hello from M9M" },
};

const EXAMPLES: Partial<Record<string, Record<string, unknown>>> = {
  [NodeType.GOOGLE_FORM_TRIGGER]: {
    googleForm: { ...googleForm, raw: googleForm },
  },
  [NodeType.STRIPE_TRIGGER]: {
    stripe: {
      eventId: "evt_example",
      eventType: "checkout.session.completed",
      timestamp: 1_768_469_400,
      livemode: false,
      objectId: "cs_example",
      amount: 2_000,
      currency: "usd",
      customerId: "cus_example",
      raw: {
        id: "cs_example",
        object: "checkout.session",
        amount_total: 2_000,
        currency: "usd",
        customer: "cus_example",
        customer_details: { name: "Ada Lovelace", email: "ada@example.com" },
      },
    },
  },
  [NodeType.WEBHOOK_TRIGGER]: {
    webhook: {
      method: "POST",
      query: {},
      headers: { "content-type": "application/json" },
      body: EXAMPLE_WEBHOOK_BODY,
    },
  },
  [NodeType.GITHUB_TRIGGER]: {
    github: {
      event: "push",
      action: "pushed",
      repo: "octocat/hello-world",
      sender: "octocat",
      title: "Fix the login page",
      message: "Fix the login page",
      url: "https://github.com/octocat/hello-world",
      branch: "main",
      number: "",
      raw: {
        ref: "refs/heads/main",
        repository: { full_name: "octocat/hello-world" },
        sender: { login: "octocat" },
        head_commit: { message: "Fix the login page" },
      },
    },
  },
};

export const getExampleEvent = (type: string): Record<string, unknown> =>
  structuredClone(EXAMPLES[type] ?? {});

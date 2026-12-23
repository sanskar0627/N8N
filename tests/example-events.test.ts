import assert from "node:assert/strict";
import { test } from "node:test";
import { nodeDefinitions } from "@/features/editor/lib/node-definitions";
import {
  getExampleEvent,
  isExampleEvent,
} from "@/features/triggers/server/example-events";
import {
  getTemplateGroups,
  WORKFLOW_TEMPLATES,
} from "@/features/workflows/templates";
import { NodeType } from "@/generated/prisma/enums";

test("test data matches the Stripe events a trigger listens to", () => {
  const { stripe } = getExampleEvent(NodeType.STRIPE_TRIGGER, {
    allowedEventTypes: ["payment_intent.payment_failed"],
  }) as {
    stripe: {
      eventType: string;
      amount: number;
      raw: { last_payment_error: { message: string } };
    };
  };
  assert.equal(stripe.eventType, "payment_intent.payment_failed");
  assert.equal(
    stripe.raw.last_payment_error.message,
    "Your card was declined.",
  );
  assert.equal(stripe.amount, 12_000);
});

test("test data matches the GitHub events a trigger listens to", () => {
  const { github } = getExampleEvent(NodeType.GITHUB_TRIGGER, {
    events: ["issues"],
  }) as { github: Record<string, unknown> };
  assert.equal(github.event, "issues");
  assert.equal(github.title, "The login page is blank on phones");
});

test("a stored example is not mistaken for received data", () => {
  for (const type of [
    NodeType.STRIPE_TRIGGER,
    NodeType.GITHUB_TRIGGER,
    NodeType.GOOGLE_FORM_TRIGGER,
    NodeType.WEBHOOK_TRIGGER,
    NodeType.GITLAB_TRIGGER,
    NodeType.SHOPIFY_TRIGGER,
    NodeType.TYPEFORM_TRIGGER,
    NodeType.TELEGRAM_TRIGGER,
    NodeType.RSS_TRIGGER,
    NodeType.WORKFLOW_FAILED_TRIGGER,
  ]) {
    const stored = JSON.parse(JSON.stringify(getExampleEvent(type)));
    assert.equal(isExampleEvent(type, stored), true, type);
  }
  assert.equal(
    isExampleEvent(NodeType.WEBHOOK_TRIGGER, {
      webhook: {
        method: "POST",
        query: {},
        headers: {},
        body: { name: "Lin" },
      },
    }),
    false,
  );
});

test("example data fills every value a trigger offers", () => {
  const optional = [
    "command",
    "commandText",
    "action",
    "status",
    "score",
    "number",
  ];
  for (const { type, group, outputs } of nodeDefinitions) {
    const data = getExampleEvent(type);
    if (group !== "trigger" || Object.keys(data).length === 0) continue;
    for (const { path } of outputs) {
      const value = path
        .split(".")
        .reduce<unknown>(
          (current, key) => (current as Record<string, unknown>)?.[key],
          data,
        );
      if (optional.includes(path.split(".")[1])) continue;
      assert.notEqual(value ?? "", "", path);
    }
  }
});

test("every template appears in exactly one group", () => {
  const grouped = getTemplateGroups().flatMap(({ templates }) => templates);
  assert.deepEqual(
    grouped.map(({ id }) => id).sort(),
    WORKFLOW_TEMPLATES.map(({ id }) => id).sort(),
  );
});

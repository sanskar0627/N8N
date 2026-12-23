import { NodeType } from "@/generated/prisma/enums";
import {
  condition,
  ifNo,
  ifYes,
  message,
  trigger,
  type WorkflowTemplate,
} from "./steps";

const stripeEvent = (stepName: string, eventType: string) =>
  trigger(stepName, NodeType.STRIPE_TRIGGER, {
    allowedEventTypes: [eventType],
  });

export const PAYMENT_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: "payment-to-slack",
    name: "Tell Slack about new payments",
    benefit: "Celebrate each sale the moment it happens.",
    steps: [
      stripeEvent("New payment", "checkout.session.completed"),
      message(
        "Share the good news",
        NodeType.SLACK,
        "slackMessage",
        "You have a new payment!\nAmount: {{stripe.price}}",
      ),
    ],
  },
  {
    id: "failed-payment-alert",
    name: "Get told when a payment fails",
    benefit: "See the reason on Discord so you can follow up.",
    steps: [
      stripeEvent("Payment failed", "payment_intent.payment_failed"),
      message(
        "Say what went wrong",
        NodeType.DISCORD,
        "discordMessage",
        "A payment failed.\nReason: {{stripe.raw.last_payment_error.message}}\nAmount: {{stripe.price}}",
      ),
    ],
  },
  {
    id: "big-payment-to-slack",
    name: "Cheer for big payments",
    benefit: "Only payments over an amount you choose reach Slack.",
    steps: [
      stripeEvent("New payment", "checkout.session.completed"),
      condition("Is it a big payment?", "isBig", {
        value: "{{stripe.total}}",
        operator: "greater_than",
        compare: "100",
      }),
      ifYes(
        "isBig",
        message(
          "Cheer on Slack",
          NodeType.SLACK,
          "slackMessage",
          "A big payment came in!\nAmount: {{stripe.price}}",
        ),
      ),
    ],
  },
  {
    id: "shopify-orders",
    name: "Share new Shopify orders on Slack",
    benefit: "Every order gets a message, and big ones stand out.",
    steps: [
      trigger("New order", NodeType.SHOPIFY_TRIGGER, {
        events: ["orders/create"],
      }),
      condition("Is it a big order?", "isBig", {
        value: "{{shopify.total}}",
        operator: "greater_than",
        compare: "100",
      }),
      ifYes(
        "isBig",
        message(
          "Celebrate a big order",
          NodeType.SLACK,
          "bigOrder",
          "*Big order!* {{shopify.title}} for {{shopify.price}}\n{{shopify.items}}\nFrom {{shopify.customerName}}. Say thank you in person.\n{{shopify.url}}",
        ),
      ),
      ifNo(
        "isBig",
        message(
          "Share the order",
          NodeType.SLACK,
          "newOrder",
          "{{shopify.title}} for {{shopify.price}}\n{{shopify.items}}\n{{shopify.url}}",
        ),
      ),
    ],
  },
];

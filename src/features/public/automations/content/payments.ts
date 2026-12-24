import type { AutomationLibrary } from "../types";

export const PAYMENT_AUTOMATIONS: AutomationLibrary = {
  "payment-to-slack": {
    slug: "stripe-payments-to-slack",
    title: "Send new Stripe payments to Slack",
    description:
      "Post a Slack message with the amount each time a Stripe checkout is completed. Learn how to show only large payments. Free workflow file.",
    answer:
      "This automation posts a message in Slack each time someone completes a Stripe checkout. The message shows the amount with its currency, such as 25.00 USD.",
    whenToUse: [
      "You sell with Stripe Checkout or payment links and want the team to see each sale.",
      "You do not want to give everyone a Stripe login.",
      "You want to change what the message says, or send only some payments.",
    ],
    stepNotes: {
      start:
        "Starts when Stripe reports a completed checkout. Other Stripe events are ignored, even if your endpoint sends them.",
      slackMessage:
        "Posts the amount. Stripe counts in cents, but M9M has already turned it into a normal price.",
    },
    tryIt:
      "Use a Stripe sandbox and pay with a test card from the Stripe docs. The Slack message should show the test amount. Repeat the webhook setup for your live account.",
    changes: [
      {
        title: "Only cheer for big payments",
        text: "Put a Condition between the two steps: {{stripe.total}} is greater than 100. Connect Slack to the Yes path. The number uses the currency of the payment, so 100 yen and 100 euros both count as 100.",
      },
      {
        title: "Say who paid",
        text: "Add {{stripe.raw.customer_details.email}} to the message. Stripe includes it in a completed checkout.",
      },
    ],
    goodToKnow: [
      "Subscription renewals do not go through a checkout. Add the event invoice.paid if you want those too.",
      "With delayed payment methods such as bank debits, a completed checkout can come before the money.",
    ],
    related: ["failed-payment-alert", "shopify-orders", "weekly-digest"],
  },
  "failed-payment-alert": {
    slug: "stripe-failed-payment-discord-alert",
    title: "Get a Discord alert when a Stripe payment fails",
    description:
      "Post the reason and the amount in Discord as soon as a Stripe payment fails, so you can help the customer. Setup steps and free file.",
    answer:
      "When a payment fails in Stripe, this automation posts the reason and the amount in a Discord channel. You see at once if a card was declined and can help the customer while they still want to buy.",
    whenToUse: [
      "You sell something where one lost customer matters, such as a course, a booking or a yearly plan.",
      "You want to notice quickly when many payments fail at once, which can mean your checkout has a problem.",
      "Your team is on Discord during the day.",
    ],
    stepNotes: {
      start: "Starts only on the Stripe event payment_intent.payment_failed.",
      discordMessage:
        "Posts the message that Stripe gives for the last error, such as a declined card, and the amount the customer tried to pay.",
    },
    tryIt:
      "In a Stripe sandbox, pay with one of the test cards that Stripe lists for declined payments. The reason should show up in Discord.",
    changes: [
      {
        title: "Ignore small amounts",
        text: "Add a Condition that checks whether {{stripe.total}} is greater than the amount you care about.",
      },
      {
        title: "Add the customer",
        text: "Add {{stripe.customerId}} to the message. You can search for it in Stripe. It is empty when the customer paid as a guest.",
      },
    ],
    goodToKnow: [
      "One customer can fail several times in a row. You get a message for each try.",
      "Stripe can also email customers about failed subscription payments. This alert is for you, not for them.",
    ],
    related: ["payment-to-slack", "workflow-failed-telegram", "website-down"],
  },
  "shopify-orders": {
    slug: "shopify-orders-to-slack",
    title: "Send new Shopify orders to Slack",
    description:
      "Post every new Shopify order in Slack with the price, the items and a link. Orders over 100 get their own message, so they stand out.",
    answer:
      "Every new Shopify order is posted in Slack with its number, price, items and a link to your Shopify admin. Orders over an amount you choose, 100 in this example, get a special message with the customer's name.",
    whenToUse: [
      "You pack orders yourself and want to see new ones without opening Shopify.",
      "You want to thank customers who place a large order.",
      "Not everybody on the team has a Shopify login.",
    ],
    stepNotes: {
      start: "Starts when Shopify reports a new order.",
      isBig:
        "Compares the order total with 100, in the currency of your shop. Both paths end in Slack, only the text differs.",
      bigOrder:
        "On the Yes path, posts the order with the words Big order in bold and the name of the customer.",
      newOrder:
        "On the No path, posts a short message with the order, what was bought and the link.",
    },
    personalize:
      "Set the limit in the condition to an amount that is large for your shop.",
    tryIt:
      "Place a test order in your shop, or send a test notification for the webhook in Shopify. Shopify's example order has made-up products, so do not worry about the names.",
    changes: [
      {
        title: "Use two channels",
        text: "Add a second Slack credential and choose it in the big order step. Large orders then go to another channel.",
      },
      {
        title: "Wait for the money",
        text: "Choose the event Order paid instead of New order when you accept payments that arrive later.",
      },
    ],
    goodToKnow: [
      "The link in the message opens your Shopify admin, so only people with a login can use it.",
      "M9M reads orders. It does not change stock or send parcels.",
    ],
    related: ["payment-to-slack", "webhook-to-airtable", "typeform-leads"],
  },
};

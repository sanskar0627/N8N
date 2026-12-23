import { createHash } from "node:crypto";
import type Stripe from "stripe";

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const firstNumber = (
  object: Record<string, unknown>,
  keys: string[],
): number | null => {
  for (const key of keys) {
    const value = object[key];
    if (typeof value === "number") {
      return value;
    }
  }
  return null;
};

const getCustomerId = (value: unknown): string | null => {
  if (typeof value === "string") {
    return value;
  }

  const customer = asRecord(value);
  return typeof customer.id === "string" ? customer.id : null;
};

const ZERO_DECIMAL_CURRENCIES = new Set(
  "bif clp djf gnf jpy kmf krw mga pyg rwf vnd vuv xaf xof xpf".split(" "),
);
const THREE_DECIMAL_CURRENCIES = new Set("bhd jod kwd omr tnd".split(" "));

const getStripeDigits = (currency: string) => {
  if (ZERO_DECIMAL_CURRENCIES.has(currency)) return 0;
  return THREE_DECIMAL_CURRENCIES.has(currency) ? 3 : 2;
};

export const getStripePrice = (
  amount: number | null,
  currency: string | null,
) => {
  if (amount === null || !currency) return { total: null, price: null };
  const digits = getStripeDigits(currency.toLowerCase());
  const total = amount / 10 ** digits;
  return {
    total,
    price: `${total.toFixed(digits)} ${currency.toUpperCase()}`,
  };
};

export const buildStripeInitialData = (event: Stripe.Event) => {
  const object = asRecord(asRecord(event.data).object);
  const amount = firstNumber(object, [
    "amount",
    "amount_total",
    "amount_received",
    "amount_paid",
  ]);
  const currency = typeof object.currency === "string" ? object.currency : null;

  return {
    stripe: {
      eventId: event.id,
      eventType: event.type,
      timestamp: event.created,
      livemode: event.livemode,
      objectId: typeof object.id === "string" ? object.id : null,
      amount,
      ...getStripePrice(amount, currency),
      currency,
      customerId: getCustomerId(object.customer),
      raw: object,
    },
  };
};

export const getStripeEventId = (
  workflowId: string,
  nodeId: string,
  stripeEventId: string,
) => {
  const digest = createHash("sha256")
    .update(`${workflowId}:${nodeId}:${stripeEventId}`)
    .digest("hex");
  return `stripe-${digest}`;
};

export const shouldProcessStripeEvent = (
  eventType: string,
  allowedEventTypes: string[],
) => allowedEventTypes.length === 0 || allowedEventTypes.includes(eventType);

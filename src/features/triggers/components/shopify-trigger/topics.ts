import {
  describeChoices,
  readChoices,
} from "@/features/triggers/lib/event-choices";

export const SHOPIFY_TOPICS = [
  {
    id: "orders/create",
    label: "New order",
    description: 'In Shopify: "Order creation"',
  },
  {
    id: "orders/paid",
    label: "Order paid",
    description: 'In Shopify: "Order payment"',
  },
  {
    id: "orders/fulfilled",
    label: "Order fulfilled",
    description: 'In Shopify: "Order fulfillment"',
  },
  {
    id: "orders/cancelled",
    label: "Order canceled",
    description: 'In Shopify: "Order cancellation"',
  },
  {
    id: "refunds/create",
    label: "Refund",
    description: 'In Shopify: "Refund create"',
  },
  {
    id: "customers/create",
    label: "New customer",
    description: 'In Shopify: "Customer creation"',
  },
  {
    id: "products/create",
    label: "New product",
    description: 'In Shopify: "Product creation"',
  },
  {
    id: "products/update",
    label: "Product changed",
    description: 'In Shopify: "Product update"',
  },
] as const;

export type ShopifyTopic = (typeof SHOPIFY_TOPICS)[number]["id"];

export const readShopifyTopics = (value: unknown): ShopifyTopic[] =>
  readChoices(SHOPIFY_TOPICS, value, ["orders/create"]);

export const describeShopifyTopics = (chosen: readonly ShopifyTopic[]) =>
  describeChoices(SHOPIFY_TOPICS, chosen);

export const getShopifySecretProblem = (value: string): string | null => {
  const secret = value.trim();
  if (!secret) return "Paste the signing code from Shopify";
  if (/^(?:shpat|shpca|shppa)_/.test(secret)) {
    return "This is an access token. Copy the code from Settings, Notifications, Webhooks instead";
  }
  return /^[\x21-\x7e]{16,200}$/.test(secret)
    ? null
    : "This doesn't look like the signing code. It is one long word of letters and numbers";
};

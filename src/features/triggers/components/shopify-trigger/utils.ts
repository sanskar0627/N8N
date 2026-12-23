import { asRecord } from "@/features/executions/lib/record";

const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

const toNumber = (value: string) =>
  value && Number.isFinite(Number(value)) ? Number(value) : null;

const describePrice = (amount: string, currency: string) => ({
  price: [amount, amount && currency].filter(Boolean).join(" "),
  total: toNumber(amount),
  currency,
});

const fullName = (person: Record<string, unknown>) =>
  [text(person.first_name), text(person.last_name)].filter(Boolean).join(" ");

const listItems = (value: unknown) =>
  (Array.isArray(value) ? value : [])
    .map((entry) => {
      const item = asRecord(entry);
      const name = text(item.title) || text(item.name);
      const variant = text(item.variant_title);
      return `${text(item.quantity) || "1"} x ${name}${variant ? ` (${variant})` : ""}`;
    })
    .join(", ");

const describeOrder = (order: Record<string, unknown>) => {
  const customer = asRecord(order.customer);
  const address = asRecord(order.billing_address ?? order.shipping_address);
  const number = text(order.name) || text(order.order_number);
  return {
    title: `Order ${number}`,
    orderNumber: number,
    ...describePrice(text(order.total_price), text(order.currency)),
    customerName: fullName(customer) || text(address.name) || fullName(address),
    customerEmail:
      text(order.email) || text(order.contact_email) || text(customer.email),
    items: listItems(order.line_items),
  };
};

const describeRefund = (refund: Record<string, unknown>) => {
  const transactions = (
    Array.isArray(refund.transactions) ? refund.transactions : []
  )
    .map(asRecord)
    .filter(({ kind }) => kind === undefined || kind === "refund");
  const amounts = transactions.map(({ amount }) => text(amount));
  const digits = Math.max(
    0,
    ...amounts.map((amount) => amount.split(".")[1]?.length ?? 0),
  );
  const sum = amounts.reduce((total, amount) => total + Number(amount), 0);
  const lines = Array.isArray(refund.refund_line_items)
    ? refund.refund_line_items.map((entry) => {
        const line = asRecord(entry);
        return { ...asRecord(line.line_item), quantity: line.quantity };
      })
    : [];
  return {
    title: "Refund",
    ...describePrice(
      amounts.length > 0 && Number.isFinite(sum) ? sum.toFixed(digits) : "",
      text(transactions[0]?.currency),
    ),
    items: listItems(lines),
  };
};

const describeProduct = (product: Record<string, unknown>) => {
  const [variant] = Array.isArray(product.variants) ? product.variants : [];
  return {
    title: text(product.title),
    ...describePrice(text(asRecord(variant).price), ""),
  };
};

const describeCustomer = (customer: Record<string, unknown>) => ({
  title: fullName(customer) || text(customer.email) || "New customer",
  customerName: fullName(customer),
  customerEmail: text(customer.email),
});

const describeTopic = (topic: string, payload: Record<string, unknown>) => {
  if (topic.startsWith("orders/")) return describeOrder(payload);
  if (topic.startsWith("refunds/")) return describeRefund(payload);
  if (topic.startsWith("products/")) return describeProduct(payload);
  return describeCustomer(payload);
};

const ADMIN_PAGES: Record<string, string> = {
  orders: "orders",
  refunds: "orders",
  products: "products",
  customers: "customers",
};

const getAdminUrl = (
  topic: string,
  shop: string,
  payload: Record<string, unknown>,
) => {
  const [kind] = topic.split("/");
  const id = text(kind === "refunds" ? payload.order_id : payload.id);
  return shop && /^\d+$/.test(id)
    ? `https://${shop}/admin/${ADMIN_PAGES[kind]}/${id}`
    : "";
};

const readShop = (value: string | null) =>
  value && /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(value) ? value : "";

export const buildShopifyData = (
  topic: string,
  shopDomain: string | null,
  payload: Record<string, unknown>,
) => {
  const shop = readShop(shopDomain);
  return {
    shopify: {
      topic,
      orderNumber: "",
      price: "",
      total: null as number | null,
      currency: "",
      customerName: "",
      customerEmail: "",
      items: "",
      ...describeTopic(topic, payload),
      url: getAdminUrl(topic, shop, payload),
      shop,
      raw: payload,
    },
  };
};

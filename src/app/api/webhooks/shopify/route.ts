import { readShopifyTopics } from "@/features/triggers/components/shopify-trigger/topics";
import { buildShopifyData } from "@/features/triggers/components/shopify-trigger/utils";
import { isBase64Signature } from "@/features/triggers/lib/verify-signature";
import { createTriggerReceiver } from "@/features/triggers/server/trigger-receiver";
import { NodeType } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

export const POST = createTriggerReceiver({
  name: "shopify",
  type: NodeType.SHOPIFY_TRIGGER,
  refusal:
    "The signature doesn't match. Paste the signing code from Shopify into the Shopify step in M9M again.",
  isAuthentic: (body, headers, secret) =>
    isBase64Signature(body, headers.get("x-shopify-hmac-sha256"), secret),
  read: ({ headers, payload, settings }) => {
    const topic = headers.get("x-shopify-topic") ?? "";
    const isChosen = readShopifyTopics(settings.events).some(
      (chosen) => chosen === topic,
    );
    return isChosen
      ? {
          data: buildShopifyData(
            topic,
            headers.get("x-shopify-shop-domain"),
            payload,
          ),
          delivery: headers.get("x-shopify-webhook-id"),
        }
      : { ignored: "This event isn't chosen in the Shopify step" };
  },
});

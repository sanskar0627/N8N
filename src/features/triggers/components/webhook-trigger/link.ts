import { EXAMPLE_WEBHOOK_BODY } from "@/features/triggers/lib/example-events";

export const getWebhookLink = (
  origin: string,
  nodeId: string,
  secret: string,
) =>
  `${origin}/api/webhooks/in/${encodeURIComponent(nodeId)}?m9m_key=${encodeURIComponent(secret)}`;

export const getCurlExample = (url: string) =>
  [
    `curl -X POST "${url}&m9m_test=1"`,
    `-H "Content-Type: application/json"`,
    `-d '${JSON.stringify(EXAMPLE_WEBHOOK_BODY)}'`,
  ].join(" \\\n  ");

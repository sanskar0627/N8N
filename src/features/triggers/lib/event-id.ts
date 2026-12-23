import { createHash } from "node:crypto";

export const getDeliveryEventId = (
  service: string,
  workflowId: string,
  nodeId: string,
  delivery: string | null | undefined,
  body: Uint8Array,
) => {
  const id =
    delivery?.slice(0, 200) || createHash("sha256").update(body).digest("hex");
  const digest = createHash("sha256")
    .update(JSON.stringify([workflowId, nodeId, id]))
    .digest("hex");
  return `${service}-${digest}`;
};

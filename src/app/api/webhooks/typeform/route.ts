import { asRecord } from "@/features/executions/lib/record";
import { buildTypeformData } from "@/features/triggers/components/typeform-trigger/utils";
import { isBase64Signature } from "@/features/triggers/lib/verify-signature";
import { createTriggerReceiver } from "@/features/triggers/server/trigger-receiver";
import { NodeType } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

const readId = (value: unknown) => (typeof value === "string" ? value : null);

export const POST = createTriggerReceiver({
  name: "typeform",
  type: NodeType.TYPEFORM_TRIGGER,
  refusal:
    "The signature doesn't match. Copy the secret from the Typeform step in M9M into Typeform again.",
  isAuthentic: (body, headers, secret) => {
    const signature = headers.get("typeform-signature") ?? "";
    return (
      signature.startsWith("sha256=") &&
      isBase64Signature(body, signature.slice("sha256=".length), secret)
    );
  },
  read: ({ payload }) =>
    payload.event_type === "form_response"
      ? {
          data: buildTypeformData(payload),
          delivery:
            readId(payload.event_id) ??
            readId(asRecord(payload.form_response).token),
        }
      : { ignored: "Only finished answers run the workflow" },
});

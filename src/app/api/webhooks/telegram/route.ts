import { buildTelegramData } from "@/features/triggers/components/telegram-trigger/message";
import { isSameSecret } from "@/features/triggers/lib/verify-signature";
import { createTriggerReceiver } from "@/features/triggers/server/trigger-receiver";
import { NodeType } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

export const POST = createTriggerReceiver({
  name: "telegram",
  type: NodeType.TELEGRAM_TRIGGER,
  refusal: "This bot isn't connected to a workflow here.",
  isAuthentic: (_body, headers, secret) =>
    isSameSecret(headers.get("x-telegram-bot-api-secret-token"), secret),
  read: ({ payload, settings }) => {
    const data = buildTelegramData(payload);
    if (!data) return { ignored: "Only messages from people run the workflow" };
    return {
      data,
      delivery:
        payload.update_id === undefined
          ? null
          : `${settings.botId ?? ""}:${payload.update_id}`,
    };
  },
  marksConnected: false,
});

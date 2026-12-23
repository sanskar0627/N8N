import { asRecord } from "@/features/executions/lib/record";

const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

const MEDIA_KINDS = [
  "photo",
  "voice",
  "video",
  "video_note",
  "audio",
  "document",
  "animation",
  "sticker",
  "location",
  "contact",
  "poll",
] as const;

const readKind = (message: Record<string, unknown>) =>
  typeof message.text === "string"
    ? "text"
    : (MEDIA_KINDS.find((kind) => message[kind] !== undefined) ?? null);

const readCommand = (value: string) => {
  const match = value.match(/^\/([A-Za-z0-9_]{1,64})(?:@\w+)?(?:\s+|$)/);
  return match
    ? {
        command: match[1].toLowerCase(),
        commandText: value.slice(match[0].length).trim(),
      }
    : { command: "", commandText: "" };
};

export const buildTelegramData = (update: Record<string, unknown>) => {
  const message = asRecord(update.message);
  const chat = asRecord(message.chat);
  const kind = readKind(message);
  const chatId = text(chat.id);
  const sender = asRecord(message.from);
  const isFromBot = sender.is_bot === true && message.sender_chat === undefined;
  if (!kind || !chatId || isFromBot) return null;

  const content = text(message.text) || text(message.caption);
  const name = [text(sender.first_name), text(sender.last_name)]
    .filter(Boolean)
    .join(" ");
  return {
    telegram: {
      text: content,
      chatId,
      from: name || text(sender.username) || text(chat.title),
      username: text(sender.username),
      ...readCommand(content),
      kind,
      raw: update,
    },
  };
};

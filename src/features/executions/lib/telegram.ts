import { NonRetriableError } from "inngest";
import { isTelegramToken } from "@/features/credentials/lib/token-format";
import { asRecord } from "@/features/executions/lib/record";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";
import {
  postToService,
  type ServiceResponse,
} from "@/features/executions/lib/service-request";

export type TelegramChat = {
  id: string;
  name: string;
  kind: "person" | "group" | "channel";
};

export type TelegramChats = {
  botUsername: string | null;
  chats: TelegramChat[];
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

const describeFailure = ({ status, body }: ServiceResponse) => {
  const detail = redactSecretsInText(text(body.description)).slice(0, 300);
  const newChatId = asRecord(body.parameters).migrate_to_chat_id;

  if (newChatId !== undefined) {
    return `This group has a new chat ID: ${newChatId}. Use that one in the step's settings.`;
  }
  if (status === 401 || status === 404) {
    return "Telegram did not accept the bot token. Copy it again from @BotFather and update the credential.";
  }
  if (status === 409) {
    return "This bot already sends its messages to a workflow or another app, so recent chats can't be listed here. To answer whoever wrote to the bot, use {{telegram.chatId}} after a Telegram message trigger. Otherwise enter the chat ID yourself.";
  }
  if (status === 429) {
    return "Telegram is limiting how many messages this bot can send. Try again in a few minutes.";
  }
  if (/blocked by the user/i.test(detail)) {
    return "This person blocked the bot. They need to unblock it in Telegram before it can write to them.";
  }
  if (/can't initiate conversation/i.test(detail)) {
    return "The bot can't write first. Ask this person to open the bot in Telegram and press Start.";
  }
  if (/user is deactivated/i.test(detail)) {
    return "This Telegram account no longer exists.";
  }
  if (/can't send messages to (bots|the bot)/i.test(detail)) {
    return "This chat ID belongs to a bot, and bots can't message each other. Use a person, group or channel.";
  }
  if (/kicked|not a member/i.test(detail)) {
    return "The bot is not in this group or channel. Add it there, then try again.";
  }
  if (/chat not found|chat_id is empty|peer_id_invalid/i.test(detail)) {
    return "Telegram can't find this chat. Check the chat ID, and make sure the person pressed Start in your bot or the bot was added to the group.";
  }
  if (/not enough rights|administrator rights|write_forbidden/i.test(detail)) {
    return "The bot isn't allowed to post here. Make it an admin of the channel, or let members send messages in the group.";
  }
  if (/webhook|resolve host|https url|ip address/i.test(detail)) {
    return "Telegram can't reach this app. It needs a public address that starts with https.";
  }
  if (status >= 500) {
    return "Telegram is having problems right now. Try again in a few minutes.";
  }
  return `Telegram did not accept the message${detail ? ` (${detail})` : ""}.`;
};

const callTelegram = async (
  token: string,
  method: string,
  payload: unknown,
  { label, signal }: { label: string; signal?: AbortSignal },
) => {
  if (!isTelegramToken(token)) {
    throw new NonRetriableError(
      `${label}: The saved bot token is not valid. Copy it again from @BotFather and update the credential.`,
    );
  }

  const response = await postToService({
    label,
    service: "Telegram",
    url: `https://api.telegram.org/bot${token}/${method}`,
    payload,
    signal,
  });
  if (!response.ok || response.body.ok !== true) {
    throw new NonRetriableError(`${label}: ${describeFailure(response)}`);
  }
  return response.body.result;
};

export const sendTelegramMessage = async (
  token: string,
  message: { chatId: string; text: string; hidePreview: boolean },
  options: { label: string; signal?: AbortSignal },
) => {
  const result = await callTelegram(
    token,
    "sendMessage",
    {
      chat_id: message.chatId,
      text: message.text,
      ...(message.hidePreview
        ? { link_preview_options: { is_disabled: true } }
        : {}),
    },
    options,
  );
  return Number(asRecord(result).message_id) || null;
};

const CHAT_KINDS: Record<string, TelegramChat["kind"]> = {
  private: "person",
  group: "group",
  supergroup: "group",
  channel: "channel",
};

export const collectTelegramChats = (updates: unknown): TelegramChat[] => {
  const chats = new Map<string, TelegramChat>();

  for (const update of Array.isArray(updates) ? updates : []) {
    for (const content of Object.values(asRecord(update))) {
      const chat = asRecord(asRecord(content).chat);
      const kind = CHAT_KINDS[text(chat.type)];
      if (!kind || !["number", "string"].includes(typeof chat.id)) continue;

      const id = String(chat.id);
      const fullName = [text(chat.first_name), text(chat.last_name)]
        .filter(Boolean)
        .join(" ");
      const name =
        text(chat.title) ||
        fullName ||
        (text(chat.username) ? `@${text(chat.username)}` : id);
      chats.delete(id);
      chats.set(id, { id, name: name.slice(0, 100), kind });
    }
  }

  return [...chats.values()].reverse().slice(0, 20);
};

export const listTelegramChats = async (
  token: string,
  signal?: AbortSignal,
): Promise<TelegramChats> => {
  const options = { label: "Telegram", signal };
  const bot = asRecord(await callTelegram(token, "getMe", {}, options));
  const updates = await callTelegram(
    token,
    "getUpdates",
    { limit: 100, timeout: 0 },
    options,
  );
  return {
    botUsername: text(bot.username) || null,
    chats: collectTelegramChats(updates),
  };
};

export const getTelegramBot = async (token: string, signal?: AbortSignal) => {
  const bot = asRecord(
    await callTelegram(token, "getMe", {}, { label: "Telegram", signal }),
  );
  return { username: text(bot.username) || null };
};

export const getTelegramWebhook = async (
  token: string,
  signal?: AbortSignal,
) => {
  const info = asRecord(
    await callTelegram(
      token,
      "getWebhookInfo",
      {},
      { label: "Telegram", signal },
    ),
  );
  return text(info.url);
};

export const setTelegramWebhook = (
  token: string,
  { url, secret }: { url: string; secret: string },
  signal?: AbortSignal,
) =>
  callTelegram(
    token,
    "setWebhook",
    {
      url,
      secret_token: secret,
      allowed_updates: ["message"],
      drop_pending_updates: true,
    },
    { label: "Telegram", signal },
  );

export const deleteTelegramWebhook = (token: string, signal?: AbortSignal) =>
  callTelegram(token, "deleteWebhook", {}, { label: "Telegram", signal });

export const TELEGRAM_CONFIG = {
  contentMax: 4_096,
  outputField: "telegramMessageContent",
  setupSteps: [
    "In Telegram, open a chat with @BotFather",
    "Send /newbot and choose a name",
    "Copy the token it gives you and add it here",
    "Open your new bot, press Start and send it a message",
  ],
  icon: "/logos/telegram.svg",
} as const;

const NUMERIC_CHAT_ID = /^-?\d{1,20}$/;
const PUBLIC_NAME = /^@[A-Za-z][A-Za-z0-9_]{3,}$/;

export const getChatIdProblem = (chatId: string): string | null => {
  if (!chatId) return "Add a chat ID";
  if (NUMERIC_CHAT_ID.test(chatId) || PUBLIC_NAME.test(chatId)) return null;
  return "A chat ID is a number such as 123456789, or @name for a public channel";
};

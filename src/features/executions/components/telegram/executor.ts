import { NonRetriableError } from "inngest";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { sendTelegramMessage } from "@/features/executions/lib/telegram";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import { truncateText } from "@/features/executions/lib/webhook-message";
import type { NodeExecutor } from "@/features/executions/types";
import { getChatIdProblem, TELEGRAM_CONFIG } from "./config";

type TelegramData = {
  variableName?: string;
  botToken?: string;
  chatId?: string;
  content?: string;
  hidePreview?: boolean;
};

const LABEL = "Telegram step";

const fail = (message: string) => new NonRetriableError(`${LABEL}: ${message}`);

export const telegramExecutor: NodeExecutor<TelegramData> = async ({
  data,
  nodeId,
  context,
  step,
  signal,
}) => {
  const { variableName, botToken } = data;
  if (!botToken) {
    throw fail("Choose a Telegram bot in the step's settings.");
  }
  if (!variableName) {
    throw fail("Variable name is required.");
  }

  const chatTemplate = data.chatId ?? "";
  const chatId = resolveTemplate(chatTemplate, context, "chat ID").trim();
  const chatProblem = getChatIdProblem(chatId);
  if (chatProblem) {
    throw fail(
      `${chatProblem}.${describeMissingVariables(chatTemplate, context)}`,
    );
  }

  const template = data.content ?? "";
  const message = truncateText(
    resolveTemplate(template, context, "message"),
    TELEGRAM_CONFIG.contentMax,
  );
  if (!message.trim()) {
    throw fail(
      `The message is empty.${describeMissingVariables(template, context)}`,
    );
  }

  return await step.run(nodeStepId("telegram-message", nodeId), async () => {
    const messageId = await sendTelegramMessage(
      botToken,
      { chatId, text: message, hidePreview: data.hidePreview === true },
      { label: LABEL, signal },
    );

    return {
      ...context,
      [variableName]: {
        telegramMessageContent: message,
        telegramMessageId: messageId,
        telegramMessageSent: true,
      },
    };
  });
};

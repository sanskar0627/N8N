import { NonRetriableError } from "inngest";
import { isAllowedWebhookUrl } from "@/features/credentials/lib/webhook-url";
import { WEBHOOK_MESSAGE_CONFIG } from "@/features/executions/components/webhook-message/config";
import { getAllowedMentions } from "@/features/executions/lib/discord-mentions";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import {
  postWebhookMessage,
  truncateText,
} from "@/features/executions/lib/webhook-message";
import type { NodeExecutor } from "@/features/executions/types";
import { CredentialType } from "@/generated/prisma/enums";

type DiscordData = {
  variableName?: string;
  webhookUrl?: string;
  content?: string;
  username?: string;
};

const LABEL = "Discord step";
const MAX_USERNAME_LENGTH = 80;

export const discordExecutor: NodeExecutor<DiscordData> = async ({
  data,
  nodeId,
  context,
  step,
  signal,
}) => {
  const { variableName, webhookUrl, content: template } = data;
  if (!template) {
    throw new NonRetriableError(`${LABEL}: Add a message`);
  }
  if (!webhookUrl) {
    throw new NonRetriableError(`${LABEL}: Add a credential`);
  }
  if (!isAllowedWebhookUrl(webhookUrl, CredentialType.DISCORD)) {
    throw new NonRetriableError(
      `${LABEL}: The webhook URL in this credential is not valid`,
    );
  }
  if (!variableName) {
    throw new NonRetriableError(`${LABEL}: Add a variable name`);
  }

  const content = truncateText(
    resolveTemplate(template, context, "message content"),
    WEBHOOK_MESSAGE_CONFIG.DISCORD.contentMax,
  );
  if (!content.trim()) {
    throw new NonRetriableError(
      `${LABEL}: The message is empty.${describeMissingVariables(template, context)}`,
    );
  }
  const username =
    truncateText(
      resolveTemplate(data.username ?? "", context, "username").trim(),
      MAX_USERNAME_LENGTH,
    ) || "M9M";

  return await step.run(nodeStepId("discord-webhook", nodeId), async () => {
    await postWebhookMessage(
      webhookUrl,
      { content, username, allowed_mentions: getAllowedMentions(template) },
      { label: LABEL, signal },
    );

    return {
      ...context,
      [variableName]: {
        discordMessageContent: content,
        discordMessageSent: true,
      },
    };
  });
};

import { NonRetriableError } from "inngest";
import { isAllowedWebhookUrl } from "@/features/credentials/lib/webhook-url";
import { WEBHOOK_MESSAGE_CONFIG } from "@/features/executions/components/webhook-message/config";
import {
  buildSlackWebhookPayload,
  escapeSlackValues,
} from "@/features/executions/lib/slack-payload";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import {
  postWebhookMessage,
  truncateText,
} from "@/features/executions/lib/webhook-message";
import type { NodeExecutor } from "@/features/executions/types";
import { CredentialType } from "@/generated/prisma/enums";

type SlackData = {
  variableName?: string;
  webhookUrl?: string;
  content?: string;
};

const LABEL = "Slack step";

export const slackExecutor: NodeExecutor<SlackData> = async ({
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
  if (!isAllowedWebhookUrl(webhookUrl, CredentialType.SLACK)) {
    throw new NonRetriableError(
      `${LABEL}: The webhook URL in this credential is not valid`,
    );
  }
  if (!variableName) {
    throw new NonRetriableError(`${LABEL}: Add a variable name`);
  }

  const maxLength = WEBHOOK_MESSAGE_CONFIG.SLACK.contentMax;
  const message = truncateText(
    resolveTemplate(template, context, "message content"),
    maxLength,
  );
  if (!message.trim()) {
    throw new NonRetriableError(
      `${LABEL}: The message is empty.${describeMissingVariables(template, context)}`,
    );
  }
  const text = truncateText(
    resolveTemplate(template, escapeSlackValues(context), "message content"),
    maxLength,
  ).replace(/&[a-z]*…$/, "…");

  return await step.run(nodeStepId("slack-webhook", nodeId), async () => {
    await postWebhookMessage(
      webhookUrl,
      buildSlackWebhookPayload(message, text),
      { label: LABEL, signal },
    );

    return {
      ...context,
      [variableName]: {
        slackMessageContent: message,
        slackMessageSent: true,
      },
    };
  });
};

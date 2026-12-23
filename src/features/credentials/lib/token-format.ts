import { CredentialType } from "@/generated/prisma/enums";
import { isAllowedWebhookUrl, isWebhookCredentialType } from "./webhook-url";

export const isTelegramToken = (value: string) =>
  /^\d{5,20}:[A-Za-z0-9_-]{30,100}$/.test(value);

export const isResendKey = (value: string) =>
  /^re_[A-Za-z0-9_-]{8,200}$/.test(value);

export const getCredentialValueProblem = (
  type: string,
  value: string,
): string | null => {
  if (type === CredentialType.TELEGRAM && !isTelegramToken(value)) {
    return "This isn't a bot token. Copy only the part that looks like 123456789:AAE... from @BotFather's message";
  }
  if (type === CredentialType.RESEND && !isResendKey(value)) {
    return "This isn't a Resend API key. It starts with re_";
  }
  if (isWebhookCredentialType(type) && !isAllowedWebhookUrl(value, type)) {
    return type === CredentialType.DISCORD
      ? "This isn't a Discord webhook URL. It starts with https://discord.com/api/webhooks/"
      : "This isn't a Slack webhook URL. It starts with https://hooks.slack.com/";
  }
  return null;
};

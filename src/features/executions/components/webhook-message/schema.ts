import { z } from "zod";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import type { WebhookMessageNodeType } from "./config";
import { WEBHOOK_MESSAGE_CONFIG } from "./config";

export const webhookMessageFormSchema = (nodeType: WebhookMessageNodeType) => {
  const config = WEBHOOK_MESSAGE_CONFIG[nodeType];

  return z.object({
    variableName: variableNameSchema,
    credentialId: z.string().min(1, "Add a credential or pick one"),
    content: z
      .string()
      .trim()
      .min(1, "Write a message")
      .max(
        config.contentMax,
        `Message cannot exceed ${config.contentMax} characters`,
      ),
    username: z.string().trim().max(80).optional(),
  });
};

export type WebhookMessageFormValues = {
  variableName: string;
  credentialId: string;
  content: string;
  username?: string;
};

export type WebhookMessageData = WebhookMessageFormValues;

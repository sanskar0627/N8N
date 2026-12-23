import { z } from "zod";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import { getChatIdProblem, TELEGRAM_CONFIG } from "./config";

export const telegramFormSchema = z.object({
  variableName: variableNameSchema,
  credentialId: z.string().min(1, "Add your Telegram bot first"),
  chatId: z
    .string()
    .trim()
    .min(1, "Choose who gets the message")
    .superRefine((value, ctx) => {
      if (!value || value.includes("{{")) return;
      const problem = getChatIdProblem(value);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
  content: z
    .string()
    .trim()
    .min(1, "Write a message")
    .max(
      TELEGRAM_CONFIG.contentMax,
      `A message can have up to ${TELEGRAM_CONFIG.contentMax} characters`,
    ),
  hidePreview: z.boolean(),
});

export type TelegramFormValues = z.infer<typeof telegramFormSchema>;

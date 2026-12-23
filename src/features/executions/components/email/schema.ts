import { z } from "zod";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import { parseAddress, splitAddresses } from "./address";
import { EMAIL_CONFIG } from "./config";

const getRecipientsProblem = (value: string) => {
  const entries = splitAddresses(value);
  const wrong = entries.find(
    (entry) => !entry.includes("{{") && !parseAddress(entry),
  );
  if (wrong) return `"${wrong}" is not an email address`;
  return entries.length > EMAIL_CONFIG.maxRecipients
    ? `One email can go to ${EMAIL_CONFIG.maxRecipients} people at most`
    : null;
};

export const emailFormSchema = z.object({
  variableName: variableNameSchema,
  credentialId: z.string().min(1, "Add your Resend key first"),
  to: z
    .string()
    .trim()
    .min(1, "Enter who gets the email")
    .superRefine((value, ctx) => {
      const problem = value.includes("{{#")
        ? null
        : getRecipientsProblem(value);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
  subject: z.string().trim().min(1, "Write a subject").max(1_000),
  content: z
    .string()
    .trim()
    .min(1, "Write a message")
    .max(EMAIL_CONFIG.contentMax, "This message is too long"),
  from: z
    .string()
    .trim()
    .refine((value) => !value || parseAddress(value) !== null, {
      message: "Enter an email address, or leave it empty",
    }),
  replyTo: z
    .string()
    .trim()
    .refine(
      (value) => !value || value.includes("{{") || parseAddress(value) !== null,
      { message: "Enter one email address, or leave it empty" },
    ),
});

export type EmailFormValues = z.infer<typeof emailFormSchema>;

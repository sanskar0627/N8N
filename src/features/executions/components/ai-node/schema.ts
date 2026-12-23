import { z } from "zod";
import { AI_PROVIDER_IDS } from "@/features/ai/providers";
import { variableNameSchema } from "@/features/executions/lib/variable-name";

export const MAX_ANSWER_TOKENS = 200_000;

const TEMPERATURE_RANGE = "Enter a number from 0 to 2";
const LENGTH_RANGE = `Enter a whole number from 16 to ${MAX_ANSWER_TOKENS}`;

export const aiNodeFormSchema = z.object({
  variableName: variableNameSchema,
  provider: z.enum(AI_PROVIDER_IDS).optional(),
  credentialId: z.string().min(1, "Add a credential or pick one"),
  model: z.string().trim().min(1, "Choose a model").max(300),
  systemPrompt: z.string().max(50_000).optional(),
  userPrompt: z
    .string()
    .min(1, "Write a prompt")
    .max(100_000, "User prompt is too long"),
  temperature: z
    .number(TEMPERATURE_RANGE)
    .min(0, TEMPERATURE_RANGE)
    .max(2, TEMPERATURE_RANGE)
    .optional(),
  maxOutputTokens: z
    .number(LENGTH_RANGE)
    .int(LENGTH_RANGE)
    .min(16, LENGTH_RANGE)
    .max(MAX_ANSWER_TOKENS, LENGTH_RANGE)
    .optional(),
  answerAsJson: z.boolean().optional(),
});

export type AiNodeFormValues = z.infer<typeof aiNodeFormSchema>;

export type AiNodeData = AiNodeFormValues;

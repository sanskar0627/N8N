import { z } from "zod";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import { WAIT_CONFIG } from "./config";

const RANGE = `Enter a whole number from ${WAIT_CONFIG.minSeconds} to ${WAIT_CONFIG.maxSeconds}`;

export const waitFormSchema = z.object({
  variableName: variableNameSchema,
  seconds: z
    .number({ error: RANGE })
    .int(RANGE)
    .min(WAIT_CONFIG.minSeconds, RANGE)
    .max(WAIT_CONFIG.maxSeconds, RANGE),
});

export type WaitFormValues = z.infer<typeof waitFormSchema>;

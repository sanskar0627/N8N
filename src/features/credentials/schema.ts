import { z } from "zod";
import { CREDENTIAL_TYPES } from "./config";
import { getCredentialValueProblem } from "./lib/token-format";

export const credentialNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(100, "Name is too long")
  .refine((name) => !name.includes("\0"), "Name has invalid characters");

export const credentialValueSchema = z
  .string()
  .trim()
  .min(1, "Enter a value")
  .min(8, "This value looks too short")
  .max(2_000, "Credential value is too long");

export const refineCredentialValue = (
  data: { type: string; value?: string },
  ctx: z.RefinementCtx,
) => {
  const problem = data.value
    ? getCredentialValueProblem(data.type, data.value)
    : null;
  if (problem) {
    ctx.addIssue({ code: "custom", path: ["value"], message: problem });
  }
};

export const createCredentialSchema = z
  .object({
    name: credentialNameSchema,
    type: z.enum(CREDENTIAL_TYPES),
    value: credentialValueSchema,
  })
  .superRefine(refineCredentialValue);

export const updateCredentialSchema = z.object({
  id: z.string(),
  name: credentialNameSchema,
  value: z.union([credentialValueSchema, z.literal("")]).optional(),
});

export const credentialFormSchema = z
  .object({
    name: credentialNameSchema,
    type: z.enum(CREDENTIAL_TYPES),
    value: credentialValueSchema,
  })
  .superRefine(refineCredentialValue);

export const credentialUpdateFormSchema = z
  .object({
    name: credentialNameSchema,
    type: z.enum(CREDENTIAL_TYPES),
    value: z.union([credentialValueSchema, z.literal("")]),
  })
  .superRefine((data, ctx) => {
    if (!data.value) {
      return;
    }
    refineCredentialValue(data, ctx);
  });

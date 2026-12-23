import { z } from "zod";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import { serviceFieldsSchema } from "../notion/schema";
import { isBaseId, isTableName } from "./config";

export const airtableFormSchema = z
  .object({
    variableName: variableNameSchema,
    credentialId: z.string().min(1, "Add your Airtable token first"),
    baseId: z
      .string()
      .trim()
      .min(1, "Choose a base")
      .refine((value) => !value || isBaseId(value), {
        message:
          "A base ID starts with app. You can also paste the table's link",
      }),
    tableId: z
      .string()
      .trim()
      .min(1, "Choose a table")
      .refine(isTableName, { message: "Enter the table's name or ID" }),
    tableName: z.string(),
    fields: serviceFieldsSchema,
  })
  .superRefine(({ tableId, fields }, ctx) => {
    if (!tableId) return;
    if (!fields.some(({ value }) => value.trim())) {
      ctx.addIssue({
        code: "custom",
        path: fields.length > 0 ? ["fields", 0, "value"] : ["fields"],
        message: "Fill in at least one field",
      });
    }
    const seen = new Set<string>();
    fields.forEach(({ id, name, value }, index) => {
      if (id || (!name.trim() && !value.trim())) return;
      const problem = !name.trim()
        ? "Add the field's name"
        : seen.has(name.trim())
          ? "This field is already filled in above"
          : null;
      seen.add(name.trim());
      if (problem) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "name"],
          message: problem,
        });
      }
    });
  });

export type AirtableFormValues = z.infer<typeof airtableFormSchema>;

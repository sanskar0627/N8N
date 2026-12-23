import { z } from "zod";
import { getTemplateProblem } from "@/features/editor/lib/template-checks";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import { NOTION_CONFIG } from "./config";

export const serviceFieldsSchema = z
  .array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: z.string(),
      value: z.string(),
    }),
  )
  .superRefine((fields, ctx) => {
    fields.forEach(({ value }, index) => {
      const problem = getTemplateProblem(value);
      if (problem) {
        ctx.addIssue({
          code: "custom",
          path: [index, "value"],
          message: problem,
        });
      }
    });
  });

export const notionFormSchema = z
  .object({
    variableName: variableNameSchema,
    credentialId: z.string().min(1, "Add your Notion connection first"),
    dataSourceId: z.string().min(1, "Choose a database"),
    databaseName: z.string(),
    fields: serviceFieldsSchema,
    content: z
      .string()
      .max(NOTION_CONFIG.contentMax, "This page text is too long"),
  })
  .superRefine(({ dataSourceId, fields }, ctx) => {
    if (!dataSourceId) return;
    const index = fields.findIndex(({ type }) => type === "title");
    if (index >= 0 && fields[index].value.trim()) return;
    ctx.addIssue({
      code: "custom",
      path: index >= 0 ? ["fields", index, "value"] : ["dataSourceId"],
      message:
        index >= 0
          ? "Every page needs a name"
          : "Wait until the fields of this database are loaded",
    });
  });

export type NotionFormValues = z.infer<typeof notionFormSchema>;

export const toServiceFieldsData = <T extends { fields: { value: string }[] }>(
  values: T,
) => ({
  ...values,
  fields: values.fields.filter(({ value }) => value.trim()),
});

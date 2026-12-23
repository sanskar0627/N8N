import { z } from "zod";
import { getTemplateProblem } from "@/features/editor/lib/template-checks";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import { getFieldNameProblem, SET_DATA_CONFIG } from "./config";

export const setDataFormSchema = z
  .object({
    variableName: variableNameSchema,
    mode: z.enum(["text", "fields"]),
    content: z
      .string()
      .max(SET_DATA_CONFIG.maxText, "This text is too long to save"),
    fields: z
      .array(z.object({ name: z.string().trim(), value: z.string() }))
      .max(SET_DATA_CONFIG.maxFields),
  })
  .superRefine(({ mode, content, fields }, ctx) => {
    const report = (path: Array<string | number>, message: string) =>
      ctx.addIssue({ code: "custom", path, message });

    if (mode === "text") {
      const problem = content.trim()
        ? getTemplateProblem(content)
        : "Write some text";
      if (problem) report(["content"], problem);
      return;
    }

    if (fields.length === 0) report(["fields"], "Add at least one value");
    const seen = new Set<string>();
    fields.forEach(({ name, value }, index) => {
      const nameProblem =
        getFieldNameProblem(name) ??
        (seen.has(name) ? "This name is already used above" : null);
      if (nameProblem) report(["fields", index, "name"], nameProblem);
      seen.add(name);
      const valueProblem = value.trim()
        ? getTemplateProblem(value)
        : "Add a value";
      if (valueProblem) report(["fields", index, "value"], valueProblem);
    });
  });

export type SetDataFormValues = z.infer<typeof setDataFormSchema>;

export const toSetData = ({
  mode,
  content,
  fields,
  variableName,
}: SetDataFormValues) => ({
  variableName,
  mode,
  content: mode === "text" ? content : "",
  fields: mode === "fields" ? fields : [],
});

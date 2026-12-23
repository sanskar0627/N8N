import { z } from "zod";
import {
  getJsonTemplateProblem,
  getTemplateProblem,
  getUrlTemplateProblem,
} from "@/features/editor/lib/template-checks";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import { isTimeoutSeconds, REQUEST_TIMEOUT } from "./timeout";

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

export const hasRequestBody = (method: string) =>
  ["POST", "PUT", "PATCH"].includes(method);

const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

const isBlankHeader = (header: { key: string; value: string }) =>
  !header.key.trim() && !header.value.trim();

export const httpRequestFormSchema = z
  .object({
    variableName: variableNameSchema,
    endpoint: z.string().trim(),
    method: z.enum(HTTP_METHODS),
    body: z.string(),
    headers: z.array(z.object({ key: z.string().trim(), value: z.string() })),
    keepGoing: z.boolean().optional(),
    timeoutSeconds: z
      .number(REQUEST_TIMEOUT.problem)
      .refine(isTimeoutSeconds, REQUEST_TIMEOUT.problem)
      .optional(),
  })
  .superRefine((values, ctx) => {
    const urlProblem = getUrlTemplateProblem(values.endpoint);
    if (urlProblem) {
      ctx.addIssue({ code: "custom", path: ["endpoint"], message: urlProblem });
    }

    if (hasRequestBody(values.method)) {
      const bodyProblem = getJsonTemplateProblem(values.body);
      if (bodyProblem) {
        ctx.addIssue({ code: "custom", path: ["body"], message: bodyProblem });
      }
    }

    values.headers.forEach((header, index) => {
      if (isBlankHeader(header)) return;
      if (!HEADER_NAME.test(header.key)) {
        ctx.addIssue({
          code: "custom",
          path: ["headers", index, "key"],
          message: header.key
            ? "Header names can't contain spaces or symbols like : and ,"
            : "Add a header name",
        });
      }
      const valueProblem = header.value.trim()
        ? getTemplateProblem(header.value)
        : "Add a value";
      if (valueProblem) {
        ctx.addIssue({
          code: "custom",
          path: ["headers", index, "value"],
          message: valueProblem,
        });
      }
    });
  });

export type HttpRequestFormValues = z.infer<typeof httpRequestFormSchema>;

export const toHttpRequestData = (values: HttpRequestFormValues) => ({
  ...values,
  headers: values.headers.filter((header) => !isBlankHeader(header)),
});

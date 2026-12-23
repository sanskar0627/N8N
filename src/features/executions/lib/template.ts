import Handlebars from "handlebars";
import { NonRetriableError } from "inngest";
import { separateClosingBrace } from "@/features/executions/lib/template-variables";
import type { WorkflowContext } from "@/features/executions/types";

const MAX_CACHED_TEMPLATES = 500;
const MAX_CACHED_TEMPLATE_LENGTH = 50_000;
const MAX_TEMPLATE_LENGTH = 1_000_000;
const MAX_RENDER_MS = 1_000;
const MAX_RENDERED_LENGTH = 5_000_000;

const templateEngine = Handlebars.create();
const templateCache = new Map<string, ReturnType<typeof Handlebars.compile>>();

class TemplateError extends Error {}

const budget = { deadline: 0, length: 0 };

const spend = (length: number) => {
  budget.length += length;
  if (budget.length > MAX_RENDERED_LENGTH) {
    throw new TemplateError("the result is too large");
  }
  if (Date.now() > budget.deadline) {
    throw new TemplateError(
      "it took too long to fill in. Loop over a smaller list",
    );
  }
};

templateEngine.registerHelper("log", () => {
  throw new TemplateError('the "log" helper is not available');
});

templateEngine.registerHelper("json", (value: unknown) => {
  const serialized = JSON.stringify(value) ?? "null";
  spend(serialized.length);
  return new Handlebars.SafeString(serialized);
});

const builtInEach = templateEngine.helpers.each;
templateEngine.registerHelper("each", function (this: unknown, ...args) {
  const options = args.at(-1) as Handlebars.HelperOptions;
  const { fn } = options;
  options.fn = (context, runtimeOptions) => {
    const rendered = fn(context, runtimeOptions);
    spend(rendered.length);
    return rendered;
  };
  return builtInEach.apply(this, args as Parameters<typeof builtInEach>);
});

const getCompiledTemplate = (template: string) => {
  const cached = templateCache.get(template);
  if (cached) {
    templateCache.delete(template);
    templateCache.set(template, cached);
    return cached;
  }

  const compiled = templateEngine.compile(separateClosingBrace(template), {
    noEscape: true,
  });
  if (template.length > MAX_CACHED_TEMPLATE_LENGTH) {
    return compiled;
  }

  if (templateCache.size >= MAX_CACHED_TEMPLATES) {
    const oldestKey = templateCache.keys().next().value;
    if (oldestKey !== undefined) {
      templateCache.delete(oldestKey);
    }
  }

  templateCache.set(template, compiled);
  return compiled;
};

const describeTemplateError = (error: unknown) => {
  if (!(error instanceof Error)) {
    return "";
  }
  if (error instanceof TemplateError) {
    return `: ${error.message}`;
  }

  const missingHelper = error.message.match(/^Missing helper: "(.+)"$/);
  if (missingHelper) {
    return `: "${missingHelper[1]}" is not a known helper`;
  }

  const line = error.message.match(/^Parse error on line (\d+)/);
  return line ? `: check the {{ }} on line ${line[1]}` : "";
};

export const resolveTemplate = (
  template: string,
  context: WorkflowContext,
  fieldName = "value",
) => {
  if (typeof template !== "string") {
    throw new NonRetriableError(`Invalid template in ${fieldName}`);
  }
  if (!template.includes("{{")) {
    return template;
  }

  try {
    if (template.length > MAX_TEMPLATE_LENGTH) {
      throw new TemplateError("it is too long");
    }

    budget.deadline = Date.now() + MAX_RENDER_MS;
    budget.length = 0;
    const rendered = getCompiledTemplate(template)(context);
    if (rendered.length > MAX_RENDERED_LENGTH) {
      throw new TemplateError("the result is too large");
    }
    return rendered;
  } catch (error) {
    throw new NonRetriableError(
      `Invalid template in ${fieldName}${describeTemplateError(error)}`,
      { cause: error },
    );
  }
};

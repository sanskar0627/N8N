import Handlebars from "handlebars";
import { NonRetriableError } from "inngest";
import {
  assertReasonableTemplate,
  separateClosingBrace,
  TemplateError,
} from "@/features/executions/lib/template-variables";
import type { WorkflowContext } from "@/features/executions/types";

const MAX_CACHED_TEMPLATES = 500;
const MAX_CACHED_TEMPLATE_LENGTH = 50_000;
const MAX_TEMPLATE_LENGTH = 1_000_000;
const MAX_RENDER_MS = 1_000;
const MAX_RENDERED_LENGTH = 5_000_000;

const templateEngine = Handlebars.create();
const templateCache = new Map<string, ReturnType<typeof Handlebars.compile>>();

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

const PRINT_HELPER = "__printValue";

templateEngine.registerHelper(PRINT_HELPER, (value: unknown) => {
  const printed = value === undefined || value === null ? "" : String(value);
  spend(printed.length);
  return printed;
});

const printValuesAsText = (program: hbs.AST.Program): hbs.AST.Program => {
  const convert = (statement: hbs.AST.Statement): hbs.AST.Statement => {
    if (statement.type === "BlockStatement") {
      const block = statement as hbs.AST.BlockStatement;
      return {
        ...block,
        program: block.program && printValuesAsText(block.program),
        inverse: block.inverse && printValuesAsText(block.inverse),
      } as hbs.AST.BlockStatement;
    }

    const mustache = statement as hbs.AST.MustacheStatement;
    if (
      mustache.type !== "MustacheStatement" ||
      mustache.path.type !== "PathExpression"
    ) {
      return statement;
    }

    const isCall = mustache.params.length > 0 || Boolean(mustache.hash);
    const value = isCall
      ? {
          type: "SubExpression",
          path: mustache.path,
          params: mustache.params,
          hash: mustache.hash,
          loc: mustache.loc,
        }
      : mustache.path;
    return {
      ...mustache,
      path: {
        type: "PathExpression",
        data: false,
        depth: 0,
        parts: [PRINT_HELPER],
        original: PRINT_HELPER,
        loc: mustache.loc,
      },
      params: [value],
      hash: undefined,
    } as unknown as hbs.AST.MustacheStatement;
  };

  return { ...program, body: program.body.map(convert) };
};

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

  const compiled = templateEngine.compile(
    printValuesAsText(templateEngine.parse(separateClosingBrace(template))),
    { noEscape: true },
  );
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
    assertReasonableTemplate(template);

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

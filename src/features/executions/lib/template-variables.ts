import Handlebars from "handlebars";
import { STEP_NAME_FIELD } from "@/features/editor/lib/step-name";
import type { WorkflowContext } from "@/features/executions/types";

type AstNode = {
  type?: string;
  data?: boolean;
  depth?: number;
  parts?: unknown[];
  path?: AstNode;
  params?: AstNode[];
  hash?: { pairs?: Array<{ value: AstNode }> };
  program?: AstNode;
  inverse?: AstNode;
  body?: AstNode[];
  blockParams?: string[];
};

export type TemplateReference = {
  parts: string[];
  optional: boolean;
  printed: boolean;
};

type Scope = { blockParams: string[] };

const UNSAFE_PATH_PARTS = new Set(["__proto__", "constructor", "prototype"]);
const HELPERS = new Set(["each", "if", "json", "lookup", "unless", "with"]);
const SAME_CONTEXT_HELPERS = new Set(["if", "unless"]);
const PLAIN_SEGMENT = /^[\p{L}\p{N}_$-]+$/u;

const MAX_TAGS = 5_000;
const MAX_TAG_LENGTH = 5_000;
const MAX_DEPTH = 200;

export class TemplateError extends Error {}

export const assertReasonableTemplate = (template: string) => {
  let tags = 0;
  let depth = 0;
  for (const [tag] of template.matchAll(/\{\{[^{}]*/g)) {
    tags++;
    if (/^\{\{~?\s*[#^]/.test(tag)) depth++;
    if (/^\{\{~?\s*\//.test(tag)) depth--;
    if (tags > MAX_TAGS) {
      throw new TemplateError("it has too many {{ }} values");
    }
    if (depth > MAX_DEPTH || tag.length > MAX_TAG_LENGTH) {
      throw new TemplateError("it is too complex");
    }
  }
};

export const separateClosingBrace = (template: string) =>
  template.replace(/(?<!\{)(\{\{[^{}]*\}\})(?=\})/g, "$1 ");

const QUOTED_OR_PATH = /"[^"]*"|'[^']*'|(?:\[[^\]]*\]|[^\s"'(){}[\]=~|#&^])+/g;
const SEGMENT = /\[[^\]]*\]|\.(\d+)(?=[./]|$)/g;

const bracketListPositions = (template: string) =>
  template.replace(/\{\{[^{}]*\}\}/g, (expression) =>
    expression.replace(QUOTED_OR_PATH, (token) =>
      /^["'\d-]/.test(token)
        ? token
        : token.replace(SEGMENT, (segment, position?: string) =>
            position === undefined ? segment : `.[${position}]`,
          ),
    ),
  );

export const prepareTemplate = (template: string) =>
  separateClosingBrace(bracketListPositions(template));

export const readTemplate = (
  template: string,
): { references: TemplateReference[]; readsWholeContext: boolean } => {
  assertReasonableTemplate(template);
  const references: TemplateReference[] = [];
  let readsWholeContext = false;

  const visitPath = (
    node: AstNode,
    scopes: Scope[],
    flags: { optional: boolean; printed: boolean },
  ) => {
    const parts = (node.parts ?? []).filter(
      (part): part is string => typeof part === "string",
    );

    if (node.data) {
      if (parts[0] === "root" && parts.length > 1) {
        references.push({ parts: parts.slice(1), ...flags });
      } else if (parts[0] === "root") {
        readsWholeContext = true;
      }
      return;
    }

    const depth = node.depth ?? 0;
    if (parts.length === 0 && depth === scopes.length) readsWholeContext = true;
    const isBlockParam = scopes.some((scope) =>
      scope.blockParams.includes(parts[0]),
    );
    if (parts.length > 0 && depth === scopes.length && !isBlockParam) {
      references.push({ parts, ...flags });
    }
  };

  const visitCall = (node: AstNode, scopes: Scope[], optional: boolean) => {
    for (const param of [
      ...(node.params ?? []),
      ...(node.hash?.pairs ?? []).map((pair) => pair.value),
    ]) {
      visit(param, scopes, optional);
    }
  };

  const helperName = (node: AstNode) => {
    const parts = node.path?.parts ?? [];
    return parts.length === 1 && !node.path?.data && !node.path?.depth
      ? String(parts[0])
      : "";
  };

  const visitBlock = (node: AstNode, scopes: Scope[]) => {
    const name = helperName(node);
    const isHelper = HELPERS.has(name) || (node.params?.length ?? 0) > 0;
    const isCondition = SAME_CONTEXT_HELPERS.has(name);

    visitCall(node, scopes, true);
    if (!isHelper && node.path) {
      visitPath(node.path, scopes, { optional: true, printed: false });
    }

    visit(
      node.program,
      isCondition
        ? scopes
        : [...scopes, { blockParams: node.program?.blockParams ?? [] }],
      true,
    );
    visit(node.inverse, scopes, true);
  };

  const visit = (
    node: AstNode | null | undefined,
    scopes: Scope[],
    optional: boolean,
  ): void => {
    switch (node?.type) {
      case "Program":
        for (const statement of node.body ?? []) {
          visit(statement, scopes, optional);
        }
        break;
      case "MustacheStatement":
        if (
          node.path?.type === "PathExpression" &&
          !node.params?.length &&
          !HELPERS.has(helperName(node))
        ) {
          visitPath(node.path, scopes, { optional, printed: true });
        }
        visitCall(node, scopes, optional);
        break;
      case "BlockStatement":
        visitBlock(node, scopes);
        break;
      case "SubExpression":
        visitCall(node, scopes, optional);
        break;
      case "PathExpression":
        visitPath(node, scopes, { optional, printed: false });
        break;
    }
  };

  visit(
    Handlebars.parse(prepareTemplate(template)) as unknown as AstNode,
    [],
    false,
  );
  return { references, readsWholeContext };
};

export const collectTemplateReferences = (template: string) =>
  readTemplate(template).references;

export const formatVariablePath = (parts: string[]) =>
  parts
    .map((part) => (PLAIN_SEGMENT.test(part) ? part : `[${part}]`))
    .join(".");

const parseVariablePath = (path: string) =>
  [...path.matchAll(/\[([^\]]*)\]|([^.[\]]+)/g)].map(
    (match) => match[1] ?? match[2],
  );

export const collectNodeTemplates = (
  data: Record<string, unknown>,
): string[] => {
  const templates: string[] = [];
  const { [STEP_NAME_FIELD]: _stepName, ...settings } = data;

  const search = (value: unknown): void => {
    if (typeof value === "string") {
      if (value.includes("{{")) {
        templates.push(value);
      }
    } else if (Array.isArray(value)) {
      value.forEach(search);
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(search);
    }
  };

  const ignoresBody =
    typeof data.method === "string" &&
    !["POST", "PUT", "PATCH"].includes(data.method);
  search(ignoresBody ? { ...settings, body: undefined } : settings);
  return templates;
};

export const extractTemplateVariables = (
  data: Record<string, unknown>,
): string[] => {
  const paths = new Set<string>();

  for (const template of collectNodeTemplates(data)) {
    try {
      for (const reference of collectTemplateReferences(template)) {
        paths.add(formatVariablePath(reference.parts));
      }
    } catch {}
  }

  return [...paths].sort();
};

const parseMockValue = (value: string): unknown => {
  if (value.trim() === "") {
    return "";
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

export const buildContextFromVariables = (
  values: Record<string, string>,
): WorkflowContext => {
  const context: WorkflowContext = {};
  const entries = Object.entries(values)
    .map(([path, value]) => ({ parts: parseVariablePath(path), value }))
    .sort((first, second) => first.parts.length - second.parts.length);

  for (const { parts, value } of entries) {
    const lastPart = parts.at(-1);
    if (
      lastPart === undefined ||
      parts.some((part) => UNSAFE_PATH_PARTS.has(part))
    ) {
      continue;
    }

    let current = context;
    for (const part of parts.slice(0, -1)) {
      if (!current[part] || typeof current[part] !== "object") {
        current[part] = {};
      }
      current = current[part] as Record<string, unknown>;
    }

    if (value.trim() === "" && Object.hasOwn(current, lastPart)) {
      continue;
    }
    current[lastPart] = parseMockValue(value);
  }

  return context;
};

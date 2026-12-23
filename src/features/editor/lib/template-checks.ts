const HELPERS = new Set([
  "json",
  "lookup",
  "if",
  "unless",
  "each",
  "with",
  "log",
]);

const EXPRESSION = /\{\{\{?([\s\S]*?)\}?\}\}/g;
const STRINGS = /"[^"]*"|'[^']*'|\[[^\]]*\]/g;

const getExpressions = (template: string) =>
  [...template.matchAll(EXPRESSION)].map((match) => match[1].trim());

const hasBlocks = (expressions: string[]) =>
  expressions.some((expression) => /^~?[#/^]/.test(expression));

export const getTemplateRoots = (template: string): string[] => {
  const expressions = getExpressions(template);
  if (hasBlocks(expressions)) return [];

  const roots = new Set<string>();
  for (const expression of expressions) {
    if (expression.startsWith("!")) continue;
    const tokens = expression
      .replace(STRINGS, " ")
      .split(/[\s()~]+/)
      .filter(Boolean);
    const paths =
      tokens.length > 0 && HELPERS.has(tokens[0]) ? tokens.slice(1) : tokens;
    for (const path of paths) {
      const root = path.split(/[.[/]/)[0];
      if (
        /^[A-Za-z_$][\w$]*$/.test(root) &&
        !HELPERS.has(root) &&
        !["this", "true", "false", "null", "undefined"].includes(root)
      ) {
        roots.add(root);
      }
    }
  }
  return [...roots];
};

export const getTemplateProblem = (template: string): string | null => {
  const opened = template.split("{{").length - 1;
  const closed = template.split("}}").length - 1;
  if (opened > closed) return "A {{ is missing its closing }}";

  const expressions = getExpressions(template);
  if (expressions.some((expression) => expression === "")) {
    return "{{ }} is empty. Put a variable name inside it";
  }
  if (hasBlocks(expressions)) return null;

  for (const expression of expressions) {
    if (expression.startsWith("!")) continue;
    const [first, ...rest] = expression.replace(STRINGS, '""').split(/\s+/);
    if (rest.length > 0 && !HELPERS.has(first)) {
      return `{{${expression}}} can't contain spaces. Use one variable, or {{json variable}}`;
    }
  }
  return null;
};

export const getJsonTemplateProblem = (body: string): string | null => {
  if (!body.trim()) return null;
  const templateProblem = getTemplateProblem(body);
  if (templateProblem) return templateProblem;
  if (hasBlocks(getExpressions(body))) return null;

  let candidate = "";
  let inString = false;
  for (let index = 0; index < body.length; index++) {
    if (body.startsWith("{{", index)) {
      const end = body.indexOf("}}", index);
      let next = end + 2;
      if (body.startsWith("{{{", index) && body[next] === "}") next++;
      candidate += inString ? "x" : "null";
      index = next - 1;
      continue;
    }
    const char = body[index];
    candidate += char;
    if (inString && char === "\\") {
      candidate += body[index + 1] ?? "";
      index++;
    } else if (char === '"') {
      inString = !inString;
    }
  }

  try {
    JSON.parse(candidate);
    return null;
  } catch {
    return "This isn't valid JSON. Check quotes, commas and brackets";
  }
};

export const getUrlTemplateProblem = (value: string): string | null => {
  const url = value.trim();
  if (!url) return "Enter a URL";
  const templateProblem = getTemplateProblem(url);
  if (templateProblem) return templateProblem;
  if (url.startsWith("{{")) return null;
  if (!/^https?:\/\//i.test(url)) return "Start the URL with https://";
  try {
    const parsed = new URL(url.replace(EXPRESSION, "1"));
    return parsed.hostname ? null : "Enter a full URL";
  } catch {
    return "This isn't a valid URL";
  }
};

export const renameTemplateVariable = (
  template: string,
  from: string,
  to: string,
) => {
  const usage = new RegExp(`(^|[\\s(~])${from}(?=[.\\s)~]|$)`, "g");
  return template.replace(EXPRESSION, (expression, inner: string) => {
    const parts = inner.split(/("[^"]*"|'[^']*')/);
    const renamed = parts
      .map((part, index) =>
        index % 2 === 1 ? part : part.replace(usage, `$1${to}`),
      )
      .join("");
    return renamed === inner
      ? expression
      : expression.replace(inner, () => renamed);
  });
};

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const trackedFiles = execFileSync("git", ["ls-files"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && existsSync(file));

const hasScriptComment = (file: string) => {
  const text = readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  let found = false;

  const visit = (node: ts.Node) => {
    if (found || node.kind === ts.SyntaxKind.JsxText) return;
    const children = node.getChildren(source);
    const isJsxText =
      node.parent &&
      (ts.isJsxOpeningLikeElement(node.parent) ||
        ts.isJsxClosingElement(node.parent) ||
        ts.isJsxOpeningFragment(node.parent) ||
        ts.isJsxClosingFragment(node.parent) ||
        ts.isJsxExpression(node.parent));
    if (children.length === 0) {
      const leading = ts.getLeadingCommentRanges(text, node.pos) ?? [];
      const trailing = isJsxText
        ? []
        : (ts.getTrailingCommentRanges(text, node.end) ?? []);
      found = leading.length > 0 || trailing.length > 0;
    }
    if (ts.isJSDoc(node)) found = true;
    children.forEach(visit);
  };

  visit(source);
  return found;
};

const patterns: Array<[RegExp, RegExp]> = [
  [/\.css$/, /\/\*/],
  [/\.sql$/, /^\s*--|\/\*/m],
  [/\.prisma$/, /(^|\s)\/\//m],
  [/(\.ya?ml|\.toml|ignore|Dockerfile|\.env\.example)$/, /^\s*#/m],
];

test("the codebase has no comments", () => {
  const offenders = trackedFiles.filter((file) => {
    if (/\.(tsx?|mts|cts|jsx?|mjs|cjs)$/.test(file)) {
      return hasScriptComment(file);
    }
    const pattern = patterns.find(([name]) => name.test(file));
    return pattern ? pattern[1].test(readFileSync(file, "utf8")) : false;
  });

  assert.deepEqual(offenders, []);
});

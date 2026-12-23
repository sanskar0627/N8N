import { decodeEntities } from "./xml";

const MAX_HTML_LENGTH = 100_000;
const BLOCK_TAG =
  /<\/?(?:p|div|br|li|ul|ol|h[1-6]|tr|table|blockquote|section|article|hr)\b[^<>]*>/gi;

const withoutHiddenParts = (html: string) => {
  let result = html;
  for (const name of ["script", "style"]) {
    const kept: string[] = [];
    const lower = result.toLowerCase();
    let position = 0;
    while (position < result.length) {
      const start = lower.indexOf(`<${name}`, position);
      if (start === -1) break;
      kept.push(result.slice(position, start));
      const end = lower.indexOf(`</${name}`, start);
      position = end === -1 ? result.length : end;
    }
    kept.push(result.slice(position));
    result = kept.join("");
  }
  return result;
};

export const shortenText = (text: string, limit: number) =>
  text.length > limit
    ? `${text
        .slice(0, limit - 3)
        .toWellFormed()
        .trimEnd()}...`
    : text;

export const toPlainText = (html: string, limit: number) => {
  const text = withoutHiddenParts(html.slice(0, MAX_HTML_LENGTH))
    .replace(BLOCK_TAG, "\n")
    .replace(/<[a-z/!][^<>]*>/gi, "");
  const lines = decodeEntities(text)
    .replaceAll("\u0000", "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim());
  return shortenText(lines.filter(Boolean).join("\n").toWellFormed(), limit);
};

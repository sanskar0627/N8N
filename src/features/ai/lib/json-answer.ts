const FENCE = "```";

const withoutFence = (value: string) =>
  value.length >= 2 * FENCE.length &&
  value.startsWith(FENCE) &&
  value.endsWith(FENCE)
    ? value
        .slice(FENCE.length, -FENCE.length)
        .replace(/^[\w-]*/, "")
        .trim()
    : value;

const parseContainer = (value: string): object | null => {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const cutOut = (value: string, open: string, close: string) => {
  const start = value.indexOf(open);
  const end = value.lastIndexOf(close);
  return start >= 0 && end > start ? value.slice(start, end + 1) : "";
};

export const parseJsonAnswer = (answer: string): object | null => {
  const inner = withoutFence(answer.trim());
  return (
    parseContainer(inner) ??
    parseContainer(cutOut(inner, "{", "}")) ??
    parseContainer(cutOut(inner, "[", "]"))
  );
};

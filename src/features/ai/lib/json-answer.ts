const FENCE = /^```[\w-]*\s*([\s\S]*?)\s*```$/;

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
  const trimmed = answer.trim();
  const inner = trimmed.match(FENCE)?.[1] ?? trimmed;
  return (
    parseContainer(inner) ??
    parseContainer(cutOut(inner, "{", "}")) ??
    parseContainer(cutOut(inner, "[", "]"))
  );
};

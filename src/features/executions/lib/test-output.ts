const DISPLAY_LIMIT = 20_000;

const stringify = (value: unknown) => {
  if (value === undefined || value === null || value === "") {
    return "The step returned nothing";
  }
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

export const formatTestOutput = (output: unknown, variableName: unknown) => {
  if (
    output &&
    typeof output === "object" &&
    typeof variableName === "string" &&
    Object.hasOwn(output, variableName)
  ) {
    return stringify((output as Record<string, unknown>)[variableName]);
  }
  return stringify(output);
};

export const truncateForDisplay = (text: string) => ({
  text: text.length > DISPLAY_LIMIT ? text.slice(0, DISPLAY_LIMIT) : text,
  isTruncated: text.length > DISPLAY_LIMIT,
});

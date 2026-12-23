const SECRET_KEY_PATTERN =
  /(api[_-]?key|private[_-]?key|access[_-]?key|secret|password|passwd|token|authorization|webhookurl|webhook[_-]url|cookie)$/i;

const PUBLIC_TOKEN_PATTERN = /(page|sync|continuation|next)[_-]?token$/i;

const SECRET_VALUE_PATTERNS = [
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}/g,
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{8,}/g,
  /\bgsk_[A-Za-z0-9]{16,}/g,
  /\bxai-[A-Za-z0-9_-]{16,}/g,
  /\bwhsec_[A-Za-z0-9+/=]{8,}/g,
  /\bAIza[A-Za-z0-9_-]{20,}/g,
  /\bxox[a-z]-[A-Za-z0-9-]{8,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bntn_[A-Za-z0-9]{20,}/g,
  /\bsecret_[A-Za-z0-9]{40,}/g,
  /\bpat[A-Za-z0-9]{14}\.[a-f0-9]{32,}/g,
  /(?<!\d)\d{6,}:[A-Za-z0-9_-]{30,}/g,
  /\bre_[A-Za-z0-9_]{16,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\bm9m_key=[A-Za-z0-9_-]{8,}/g,
  /https:\/\/hooks\.slack\.com\/(?:services|triggers|workflows)\/[^\s"'<>]+/g,
  /https:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/[^\s"'<>]+/g,
];

const UNSAFE_PATH_PARTS = new Set(["__proto__", "constructor", "prototype"]);

export const redactSecretsInText = (value: string) =>
  SECRET_VALUE_PATTERNS.reduce(
    (text, pattern) => text.replace(pattern, "[redacted]"),
    value,
  );

const isSecretEntry = (key: string, value: unknown) =>
  value !== null &&
  typeof value !== "boolean" &&
  SECRET_KEY_PATTERN.test(key) &&
  !PUBLIC_TOKEN_PATTERN.test(key);

export const redactExecutionOutput = (value: unknown): unknown => {
  if (typeof value === "string") {
    return redactSecretsInText(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactExecutionOutput(item));
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (UNSAFE_PATH_PARTS.has(key)) {
      continue;
    }

    result[key] = isSecretEntry(key, child)
      ? "[redacted]"
      : redactExecutionOutput(child);
  }

  return result;
};

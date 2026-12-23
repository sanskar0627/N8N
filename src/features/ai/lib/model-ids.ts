import type { AiModel, AiProviderId } from "../providers";

const OPENROUTER_PREFIXES: Partial<Record<AiProviderId, string>> = {
  GEMINI: "google/",
  ANTHROPIC: "anthropic/",
  OPENAI: "openai/",
  MISTRAL: "mistralai/",
  DEEPSEEK: "deepseek/",
  XAI: "x-ai/",
};

const DIFFERENT_NAMES: Partial<Record<AiProviderId, Record<string, string>>> = {
  DEEPSEEK: { "deepseek-flash": "deepseek-v4.1-flash" },
};

const SNAPSHOT_DATE = /-(?:\d{8}|\d{4}-\d{2}-\d{2})$/;

export const withoutDate = (id: string) => id.replace(SNAPSHOT_DATE, "");

export const withoutVariant = (id: string) => id.replace(/:[\w-]+$/, "");

export const isSameModel = (left: string, right: string) =>
  left === right || withoutDate(left) === right || left === withoutDate(right);

export const isFromVendor = (id: string, provider: AiProviderId) => {
  const prefix = OPENROUTER_PREFIXES[provider];
  return prefix !== undefined && id.replace(/^~/, "").startsWith(prefix);
};

export const toOpenRouterModel = (provider: AiProviderId, id: string) => {
  const prefix = OPENROUTER_PREFIXES[provider];
  if (!prefix) return null;
  const known = DIFFERENT_NAMES[provider]?.[id];
  if (known) return prefix + known;
  const name = withoutDate(id);
  return (
    prefix +
    (provider === "ANTHROPIC" ? name.replace(/(\d)-(?=\d)/g, "$1.") : name)
  );
};

export const fromOpenRouterModel = (provider: AiProviderId, id: string) => {
  const prefix = OPENROUTER_PREFIXES[provider];
  if (!prefix || !id.startsWith(prefix)) return null;
  const name = withoutVariant(id.slice(prefix.length));
  const known = Object.entries(DIFFERENT_NAMES[provider] ?? {}).find(
    ([, other]) => other === name,
  );
  if (known) return known[0];
  return provider === "ANTHROPIC" ? name.replaceAll(".", "-") : name;
};

export const mapModel = (
  id: string,
  from: AiProviderId,
  to: AiProviderId,
): string | null => {
  if (from === to) return id;
  if (to === "OPENROUTER") return toOpenRouterModel(from, id);
  if (from === "OPENROUTER") return fromOpenRouterModel(to, id);
  return null;
};

export const findModel = (models: readonly AiModel[], id: string) =>
  models.find((model) => model.id === id) ??
  models.find(
    (model) =>
      isSameModel(model.id, id) ||
      model.aliases?.includes(id) ||
      (id.includes("/") && model.id === withoutVariant(id)),
  );

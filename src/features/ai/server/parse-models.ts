import { asRecord } from "@/features/executions/lib/record";
import { withoutDate } from "../lib/model-ids";
import { AI_PROVIDERS, type AiModel, type AiProviderId } from "../providers";

type Entry = Record<string, unknown>;

type ListedModel = AiModel & { released?: number };

const text = (value: unknown) => (typeof value === "string" ? value : "");

const positive = (...values: unknown[]) =>
  values.find(
    (value): value is number => typeof value === "number" && value > 0,
  );

const entries = (value: unknown): Entry[] =>
  Array.isArray(value) ? value.map(asRecord) : [];

const texts = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

const NOT_FOR_CHAT =
  /audio|babbage|codex|computer-use|davinci|deep-research|embed|guard|image|imagine|live|lyria|moderation|nano-banana|\bocr\b|omni|orpheus|realtime|robotics|search|sora|speech|transcri|\btts\b|video|voice|voxtral|whisper/i;

const OPENAI_CHAT = /^(?:ft:)?(?:gpt-|chatgpt-|chat-|o\d)/;
const OPENAI_OTHER_ENDPOINT = /-pro(?:-\d{4}-\d{2}-\d{2})?$|-instruct/;

const ACRONYMS: Record<string, string> = {
  gpt: "GPT",
  oss: "OSS",
  chatgpt: "ChatGPT",
  deepseek: "DeepSeek",
};

const toTitle = (word: string) =>
  ACRONYMS[word] ??
  (/^\d+(?:\.\d+)?b$/.test(word)
    ? word.toUpperCase()
    : word.charAt(0).toUpperCase() + word.slice(1));

export const toFriendlyName = (id: string) =>
  (id.split("/").at(-1) ?? id)
    .split("-")
    .filter(Boolean)
    .map(toTitle)
    .join(" ")
    .replace(/^GPT (?=[\dO])/, "GPT-");

const nameFor = (provider: AiProviderId, id: string) =>
  AI_PROVIDERS[provider].suggestedModels.find((model) => model.id === id)
    ?.name ?? toFriendlyName(id);

const isExpired = (value: unknown, now: number) =>
  Boolean(text(value)) && Date.parse(text(value)) <= now;

const parseGemini = (body: Entry): ListedModel[] =>
  entries(body.models).flatMap((entry) => {
    const id = text(entry.name).replace(/^models\//, "");
    const isUsable =
      texts(entry.supportedGenerationMethods).includes("generateContent") &&
      !NOT_FOR_CHAT.test(id);
    return isUsable
      ? [
          {
            id,
            name: text(entry.displayName) || toFriendlyName(id),
            context: positive(entry.inputTokenLimit),
          },
        ]
      : [];
  });

const parseAnthropic = (body: Entry): ListedModel[] =>
  entries(body.data)
    .filter((entry) => entry.lifecycle !== "retired")
    .map((entry) => ({
      id: text(entry.id),
      name: text(entry.display_name) || toFriendlyName(text(entry.id)),
      context: positive(entry.max_input_tokens),
      released: Date.parse(text(entry.created_at)) || undefined,
    }));

const parseOpenRouter = (body: Entry, now: number): ListedModel[] =>
  entries(body.data).flatMap((entry) => {
    const id = text(entry.id);
    const outputs = texts(asRecord(entry.architecture).output_modalities);
    const pricing = asRecord(entry.pricing);
    const isUsable =
      outputs.length === 1 &&
      outputs[0] === "text" &&
      !/:batch$|^openrouter\/bodybuilder$/.test(id) &&
      !isExpired(entry.expiration_date, now);
    if (!isUsable) return [];

    const isFree =
      Number(pricing.prompt) === 0 && Number(pricing.completion) === 0;
    return [
      {
        id,
        name: (text(entry.name) || toFriendlyName(id)).replace(
          / \(free\)$/,
          "",
        ),
        context: positive(entry.context_length),
        ...(isFree ? { isFree } : {}),
      },
    ];
  });

const parseOpenAiStyle =
  (
    provider: AiProviderId,
    isUsable: (entry: Entry, id: string, now: number) => boolean,
  ) =>
  (body: Entry, now: number): ListedModel[] =>
    entries(body.data).flatMap((entry) => {
      const id = text(entry.id);
      if (NOT_FOR_CHAT.test(id) || !isUsable(entry, id, now)) return [];
      const aliases = texts(entry.aliases);
      return [
        {
          id,
          name: nameFor(provider, id),
          context: positive(
            entry.context_window,
            entry.context_length,
            entry.max_context_length,
          ),
          released: positive(entry.created),
          ...(aliases.length > 0 ? { aliases } : {}),
        },
      ];
    });

const PARSERS: Record<
  AiProviderId,
  (body: Entry, now: number) => ListedModel[]
> = {
  OPENROUTER: parseOpenRouter,
  GEMINI: parseGemini,
  ANTHROPIC: parseAnthropic,
  OPENAI: parseOpenAiStyle(
    "OPENAI",
    (_entry, id) => OPENAI_CHAT.test(id) && !OPENAI_OTHER_ENDPOINT.test(id),
  ),
  GROQ: parseOpenAiStyle("GROQ", ({ active }) => active !== false),
  MISTRAL: parseOpenAiStyle(
    "MISTRAL",
    ({ capabilities, archived }) =>
      asRecord(capabilities).completion_chat === true && archived !== true,
  ),
  DEEPSEEK: parseOpenAiStyle("DEEPSEEK", () => true),
  XAI: parseOpenAiStyle("XAI", () => true),
};

const withoutRepeats = (models: ListedModel[]) => {
  const kept: ListedModel[] = [];
  const ids = new Set(models.map(({ id }) => id));
  const seen = new Set<string>();
  for (const model of models) {
    const undated = withoutDate(model.id);
    const isDatedCopy = undated !== model.id && ids.has(undated);
    const isOtherName = model.aliases?.some((alias) => seen.has(alias));
    if (!model.id || seen.has(model.id) || isDatedCopy || isOtherName) continue;
    seen.add(model.id);
    kept.push(model);
  }
  return kept;
};

export const parseModels = (
  provider: AiProviderId,
  body: unknown,
  now = Date.now(),
) => PARSERS[provider](asRecord(body), now);

export const toModelList = (
  provider: AiProviderId,
  listed: ListedModel[],
): AiModel[] => {
  const sorted =
    provider === "OPENROUTER"
      ? listed
      : listed.toSorted(
          (left, right) => (right.released ?? 0) - (left.released ?? 0),
        );
  return withoutRepeats(sorted).map(
    ({ released: _released, context, ...model }) =>
      context === undefined ? model : { ...model, context },
  );
};

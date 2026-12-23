import { readLimitedBytes } from "@/features/executions/lib/limited-response";
import { asRecord } from "@/features/executions/lib/record";
import type { AiModel, AiProviderId } from "../providers";
import { parseModels, toModelList } from "./parse-models";

const TIMEOUT_MS = 12_000;
const MAX_RESPONSE_BYTES = 8 * 1_048_576;
const MAX_PAGES = 10;

export type ModelListProblem = "rejected" | "busy" | "unavailable";

export class ModelListError extends Error {
  constructor(readonly problem: ModelListProblem) {
    super(problem);
    this.name = "ModelListError";
  }
}

type ModelSource = {
  url: string;
  headers: (apiKey: string) => Record<string, string>;
  getNextPage?: (
    body: Record<string, unknown>,
  ) => Record<string, string> | null;
};

const bearer = (apiKey: string) => ({ Authorization: `Bearer ${apiKey}` });

const SOURCES: Record<AiProviderId, ModelSource> = {
  OPENROUTER: {
    url: "https://openrouter.ai/api/v1/models",
    headers: () => ({}),
  },
  GEMINI: {
    url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
    headers: (apiKey) => ({ "x-goog-api-key": apiKey }),
    getNextPage: ({ nextPageToken }) =>
      typeof nextPageToken === "string" && nextPageToken
        ? { pageToken: nextPageToken }
        : null,
  },
  ANTHROPIC: {
    url: "https://api.anthropic.com/v1/models?limit=1000",
    headers: (apiKey) => ({
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    }),
    getNextPage: ({ has_more, last_id }) =>
      has_more === true && typeof last_id === "string" && last_id
        ? { after_id: last_id }
        : null,
  },
  OPENAI: { url: "https://api.openai.com/v1/models", headers: bearer },
  GROQ: { url: "https://api.groq.com/openai/v1/models", headers: bearer },
  MISTRAL: { url: "https://api.mistral.ai/v1/models", headers: bearer },
  DEEPSEEK: { url: "https://api.deepseek.com/models", headers: bearer },
  XAI: { url: "https://api.x.ai/v1/models", headers: bearer },
};

const toProblem = (status: number, body: string): ModelListProblem => {
  if (status === 401 || status === 403) return "rejected";
  if (status === 400 && /api[ _-]?key/i.test(body)) return "rejected";
  return status === 429 ? "busy" : "unavailable";
};

const fetchPage = async (
  url: URL,
  headers: Record<string, string>,
  signal: AbortSignal,
) => {
  const response = await fetch(url, {
    headers: { Accept: "application/json", ...headers },
    redirect: "manual",
    cache: "no-store",
    signal,
  });
  const { bytes, exceeded } = await readLimitedBytes(
    response.body,
    MAX_RESPONSE_BYTES,
  );
  const body = bytes.toString("utf8");
  if (!response.ok || exceeded) {
    throw new ModelListError(toProblem(response.status, body));
  }
  return asRecord(JSON.parse(body));
};

export const fetchModels = async (
  provider: AiProviderId,
  apiKey = "",
): Promise<AiModel[]> => {
  const { url, headers, getNextPage } = SOURCES[provider];
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const page = new URL(url);
  const listed: ReturnType<typeof parseModels> = [];

  try {
    for (let count = 0; count < MAX_PAGES; count++) {
      const body = await fetchPage(page, headers(apiKey), signal);
      listed.push(...parseModels(provider, body));
      const next = getNextPage?.(body);
      if (!next) break;
      for (const [name, value] of Object.entries(next)) {
        page.searchParams.set(name, value);
      }
    }
  } catch (error) {
    throw error instanceof ModelListError
      ? error
      : new ModelListError("unavailable");
  }

  const models = toModelList(provider, listed);
  if (models.length === 0) throw new ModelListError("unavailable");
  return models;
};

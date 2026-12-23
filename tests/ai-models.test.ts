import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import {
  chooseOfferedModel,
  filterGroups,
  formatContext,
  groupModels,
  limitToVendor,
} from "../src/features/ai/lib/model-list";
import { AI_PROVIDERS, type AiModel } from "../src/features/ai/providers";
import {
  fetchModels,
  ModelListError,
} from "../src/features/ai/server/fetch-models";
import { createModelCache } from "../src/features/ai/server/model-cache";
import {
  parseModels,
  toModelList,
} from "../src/features/ai/server/parse-models";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

const idsOf = (models: readonly AiModel[]) => models.map(({ id }) => id);

const parse = (provider: Parameters<typeof parseModels>[0], body: unknown) =>
  toModelList(provider, parseModels(provider, body, Date.UTC(2026, 11, 23)));

const data = (...ids: string[]) => ({
  data: ids.map((id, index) => ({ id, created: 1_000 - index })),
});

test("Google: keeps text models and follows every page", async () => {
  const calls: Array<{ url: URL; key: string | null }> = [];
  const model = (name: string, methods = ["generateContent"]) => ({
    name: `models/${name}`,
    displayName: name.toUpperCase(),
    inputTokenLimit: 1_048_576,
    supportedGenerationMethods: methods,
  });
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    calls.push({
      url,
      key: new Headers(init?.headers).get("x-goog-api-key"),
    });
    return Response.json(
      url.searchParams.get("pageToken") === "two"
        ? { models: [model("gemini-3.8-flash"), model("gemini-3-flash-image")] }
        : {
            models: [
              model("gemini-3.6-flash"),
              model("gemini-embedding-001", ["embedContent"]),
              model("gemini-3.1-flash-preview-tts"),
            ],
            nextPageToken: "two",
          },
    );
  };

  const models = await fetchModels("GEMINI", "google-key");
  assert.deepEqual(idsOf(models), ["gemini-3.6-flash", "gemini-3.8-flash"]);
  assert.equal(models[0].context, 1_048_576);
  assert.equal(calls.length, 2);
  for (const { url, key } of calls) {
    assert.equal(key, "google-key");
    assert.doesNotMatch(url.href, /google-key/);
  }
});

test("Anthropic: follows pages and drops retired models", async () => {
  globalThis.fetch = async (input) => {
    const after = new URL(String(input)).searchParams.get("after_id");
    return Response.json(
      after === "claude-opus-5-6"
        ? {
            data: [
              { id: "claude-haiku-4-5-20251001", display_name: "Haiku" },
              { id: "claude-sonnet-4-5-20250929", lifecycle: "retired" },
            ],
            has_more: false,
          }
        : {
            data: [
              {
                id: "claude-opus-5-6",
                display_name: "Claude Opus 5.6",
                max_input_tokens: 1_000_000,
              },
            ],
            has_more: true,
            last_id: "claude-opus-5-6",
          },
    );
  };
  assert.deepEqual(idsOf(await fetchModels("ANTHROPIC", "key")), [
    "claude-opus-5-6",
    "claude-haiku-4-5-20251001",
  ]);
});

test("OpenAI: lists chat models only, without dated copies", () => {
  const models = parse(
    "OPENAI",
    data(
      "gpt-6-luna",
      "gpt-5.4-mini",
      "gpt-5.4-mini-2026-03-17",
      "gpt-5.5-pro",
      "gpt-5.3-codex",
      "gpt-4o-audio-preview",
      "gpt-image-2",
      "gpt-3.5-turbo-instruct",
      "text-embedding-3-large",
      "whisper-1",
      "o3",
    ),
  );
  assert.deepEqual(idsOf(models), ["gpt-6-luna", "gpt-5.4-mini", "o3"]);
  assert.equal(models[0].name, "GPT-6 Luna");
});

test("OpenRouter: text output only, marks free, skips batch and expired", () => {
  const entry = (id: string, extra: object = {}) => ({
    id,
    name: `Maker: ${id}`,
    context_length: 1_000,
    architecture: { output_modalities: ["text"] },
    pricing: { prompt: "0.1", completion: "0.2" },
    ...extra,
  });
  const models = parse("OPENROUTER", {
    data: [
      entry("a/one:free", {
        name: "A: One (free)",
        pricing: { prompt: "0", completion: "0" },
      }),
      entry("a/one"),
      entry("a/one:batch"),
      entry("a/picture", {
        architecture: { output_modalities: ["image", "text"] },
      }),
      entry("a/gone", { expiration_date: "2026-01-01" }),
      entry("openrouter/auto", { pricing: { prompt: "-1", completion: "-1" } }),
    ],
  });
  assert.deepEqual(idsOf(models), ["a/one:free", "a/one", "openrouter/auto"]);
  assert.deepEqual(
    models.map(({ isFree }) => isFree === true),
    [true, false, false],
  );
  assert.equal(models[0].name, "A: One");
});

test("Groq, Mistral, DeepSeek and xAI: only models that can chat", () => {
  assert.deepEqual(
    idsOf(
      parse("GROQ", {
        data: [
          { id: "llama-3.1-8b-instant", active: true, context_window: 131_072 },
          { id: "old", active: false },
          { id: "whisper-large-v3", active: true },
          { id: "meta-llama/llama-prompt-guard-2-86m", active: true },
        ],
      }),
    ),
    ["llama-3.1-8b-instant"],
  );
  const mistral = parse("MISTRAL", {
    data: [
      {
        id: "mistral-5-flash",
        aliases: ["mistral-5-0-flash"],
        capabilities: { completion_chat: true },
        max_context_length: 1_000_000,
      },
      {
        id: "mistral-5-0-flash",
        aliases: ["mistral-5-flash"],
        capabilities: { completion_chat: true },
      },
      { id: "mistral-embed", capabilities: { completion_chat: false } },
    ],
  });
  assert.deepEqual(idsOf(mistral), ["mistral-5-flash"]);
  assert.equal(mistral[0].name, "Mistral 5 Flash");
  assert.deepEqual(idsOf(parse("DEEPSEEK", data("deepseek-flash"))), [
    "deepseek-flash",
  ]);
  assert.deepEqual(
    idsOf(parse("XAI", data("grok-4.7", "grok-imagine-image-2.0"))),
    ["grok-4.7"],
  );
});

test("a failed list says whether the key or the service is the problem", async () => {
  const problemFor = async (respond: () => Response | Promise<Response>) => {
    globalThis.fetch = async () => respond();
    try {
      await fetchModels("OPENAI", "secret-key");
    } catch (error) {
      assert.ok(error instanceof ModelListError);
      assert.doesNotMatch(String(error), /secret-key/);
      return error.problem;
    }
    return null;
  };
  assert.equal(
    await problemFor(() => new Response("{}", { status: 401 })),
    "rejected",
  );
  assert.equal(
    await problemFor(() => new Response("API key not valid", { status: 400 })),
    "rejected",
  );
  assert.equal(
    await problemFor(() => new Response("{}", { status: 429 })),
    "busy",
  );
  assert.equal(await problemFor(() => new Response("<html>")), "unavailable");
  assert.equal(
    await problemFor(() => Response.json({ data: [] })),
    "unavailable",
  );
  assert.equal(
    await problemFor(() => {
      throw new TypeError("fetch failed");
    }),
    "unavailable",
  );
});

test("lists are cached, loaded once at a time and kept when a service is down", async () => {
  let time = 0;
  let loads = 0;
  const cache = createModelCache(() => time);
  const load = () =>
    cache.load("key", async () => {
      loads++;
      return [{ id: "a", name: "A" }];
    });
  await Promise.all([load(), load()]);
  assert.equal(loads, 1);
  assert.equal(cache.getFresh("key")?.length, 1);

  time = 30 * 60_000;
  assert.equal(cache.getFresh("key"), null);
  const older = await cache.load("key", async () => {
    throw new ModelListError("unavailable");
  });
  assert.deepEqual(idsOf(older), ["a"]);
  await assert.rejects(
    cache.load("key", async () => {
      throw new ModelListError("rejected");
    }),
  );
  await assert.rejects(
    cache.load("other", async () => {
      throw new ModelListError("unavailable");
    }),
  );
});

const mixed: AiModel[] = [
  { id: "z/small", name: "Zed: Small" },
  { id: "google/gemini-3.6-flash", name: "Google: Gemini 3.6 Flash" },
  { id: "nvidia/nemo:free", name: "NVIDIA: Nemo", isFree: true },
  { id: "gryphe/mythomax", name: "MythoMax" },
];

test("groups models by maker with suggestions first", () => {
  const groups = groupModels(mixed, [mixed[2]], true);
  assert.deepEqual(
    groups.map(({ label, models }) => [label, models[0].name]),
    [
      ["Suggested", "NVIDIA: Nemo"],
      ["Google", "Gemini 3.6 Flash"],
      ["Gryphe", "MythoMax"],
      ["Zed", "Small"],
    ],
  );
  const find = (search: string, isFreeOnly = false) =>
    filterGroups(groups, search, isFreeOnly).flatMap(({ models }) =>
      idsOf(models),
    );
  assert.deepEqual(find("gemini flash"), ["google/gemini-3.6-flash"]);
  assert.deepEqual(find("google/gemini-3.6"), ["google/gemini-3.6-flash"]);
  assert.deepEqual(find("", true), ["nvidia/nemo:free"]);
  assert.deepEqual(find("nothing like it"), []);
  assert.deepEqual(idsOf(limitToVendor(mixed, "GEMINI")), [
    "google/gemini-3.6-flash",
  ]);
});

test("falls back to an offered model when the default is gone", () => {
  const { suggestedModels } = AI_PROVIDERS.ANTHROPIC;
  const defaultModel = "claude-sonnet-4-5";
  const offered = [
    { id: "claude-opus-5-6", name: "Opus" },
    { id: "claude-sonnet-5-6", name: "Sonnet" },
  ];
  assert.equal(
    chooseOfferedModel(offered, defaultModel, suggestedModels)?.id,
    "claude-sonnet-5-6",
  );
  assert.equal(
    chooseOfferedModel(
      [...offered, { id: `${defaultModel}-20250929`, name: "Old" }],
      defaultModel,
      suggestedModels,
    )?.name,
    "Old",
  );
});

test("shows how much a model can read in short", () => {
  assert.equal(formatContext(undefined), null);
  assert.equal(formatContext(131_072), "131K");
  assert.equal(formatContext(1_050_000), "1M");
  assert.equal(formatContext(1_310_720), "1.3M");
});

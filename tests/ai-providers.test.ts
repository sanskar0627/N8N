import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { parseJsonAnswer } from "../src/features/ai/lib/json-answer";
import { findModel, mapModel } from "../src/features/ai/lib/model-ids";
import {
  AI_PROVIDER_IDS,
  AI_PROVIDERS,
  isAiProviderId,
} from "../src/features/ai/providers";
import { describeAiError } from "../src/features/ai/server/describe-error";
import {
  getCredentialTypeForNode,
  NODE_CREDENTIAL_TYPES,
} from "../src/features/credentials/config";
import {
  collectNodeCredentialRefs,
  findInvalidNodeCredentialRef,
} from "../src/features/credentials/lib/ai-credentials";
import { hydrateNodeData } from "../src/features/credentials/lib/hydrate-ai-node-data";
import {
  getNodeDefinition,
  getSetupProblem,
} from "../src/features/editor/lib/node-catalog";
import { getUpstreamVariables } from "../src/features/editor/lib/variables";
import {
  AI_NODE_TYPES,
  getAiNodeConfig,
  getDefaultModel,
  getSuggestedModels,
} from "../src/features/executions/components/ai-node/config";
import { aiExecutors } from "../src/features/executions/components/ai-node/executor";
import { aiNodeFormSchema } from "../src/features/executions/components/ai-node/schema";
import { summarizeStepValue } from "../src/features/executions/lib/step-summary";
import type { StepTools } from "../src/features/executions/types";
import {
  copyNodeData,
  findGraphProblem,
  mergeStoredNodeData,
} from "../src/features/workflows/server/graph";
import {
  buildWorkflowFile,
  readWorkflowFile,
} from "../src/features/workflows/server/workflow-file";
import { NodeType } from "../src/generated/prisma/enums";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

type Call = { url: string; headers: Headers; body: Record<string, unknown> };

const stubFetch = (body: unknown, status = 200) => {
  const calls: Call[] = [];
  globalThis.fetch = async (input, init = {}) => {
    calls.push({
      url: String(input),
      headers: new Headers(init.headers),
      body: JSON.parse(String(init.body)),
    });
    return Response.json(body, { status });
  };
  return calls;
};

const chatReply = (content: string, finish_reason = "stop") => ({
  id: "1",
  object: "chat.completion",
  created: 1,
  model: "m",
  choices: [
    { index: 0, message: { role: "assistant", content }, finish_reason },
  ],
  usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
});

const run = async (type: keyof typeof aiExecutors, data: object) => {
  const context = await aiExecutors[type]({
    data: { variableName: "out", apiKey: "test-key", userPrompt: "x", ...data },
    nodeId: "n",
    workflowId: "w",
    userId: "u",
    context: {},
    step: {
      run: async (_id: string, fn: () => unknown) => await fn(),
    } as unknown as StepTools,
  } as never);
  return context.out as Record<string, unknown>;
};

test("every AI step has a complete setup and suggested models", () => {
  for (const type of AI_NODE_TYPES) {
    const { providers, defaultProvider, outputField } = getAiNodeConfig(type);
    assert.equal(NODE_CREDENTIAL_TYPES[type], defaultProvider);
    assert.ok(providers.includes(defaultProvider));
    assert.equal(getNodeDefinition(type)?.outputs[0].path, outputField);
    for (const provider of providers) {
      assert.ok(getDefaultModel(type, provider));
      assert.ok(getSuggestedModels(type, provider).length > 1);
    }
  }
  assert.ok(AI_PROVIDER_IDS.every(isAiProviderId));
});

test("steps without a chosen service keep the one they always used", () => {
  assert.equal(getCredentialTypeForNode("OPENAI", {}), "OPENROUTER");
  assert.equal(getCredentialTypeForNode("ANTHROPIC", {}), "ANTHROPIC");
  assert.equal(getCredentialTypeForNode("GEMINI", {}), "GEMINI");
  assert.equal(
    getCredentialTypeForNode("GEMINI", { provider: "OPENROUTER" }),
    "OPENROUTER",
  );
  assert.equal(
    getCredentialTypeForNode("OPENAI", { provider: "OPENAI" }),
    "OPENAI",
  );
});

test("a credential must match the chosen service", () => {
  const check = (provider: string | undefined, type: "GEMINI" | "OPENROUTER") =>
    findInvalidNodeCredentialRef(
      collectNodeCredentialRefs([
        { type: NodeType.GEMINI, data: { credentialId: "c", provider } },
      ]),
      [{ id: "c", type }],
    );
  assert.equal(check(undefined, "GEMINI"), null);
  assert.equal(check("OPENROUTER", "OPENROUTER"), null);
  assert.match(check("OPENROUTER", "GEMINI") ?? "", /different service/);
  assert.match(check(undefined, "OPENROUTER") ?? "", /different service/);

  const problem = findGraphProblem([
    {
      id: "n",
      type: NodeType.GEMINI,
      position: { x: 0, y: 0 },
      data: { provider: "GROQ" },
    },
  ]);
  assert.match(problem ?? "", /choose another one/);
});

test("a key saved on the step is only used with its own service", async () => {
  const stored = { type: "GEMINI", data: { apiKey: "own-key" } };
  const merge = (data: Record<string, unknown>) =>
    mergeStoredNodeData({ type: "GEMINI", data }, stored, (key) => key);
  assert.equal(merge({ provider: "GEMINI" }).apiKey, "own-key");
  assert.equal(merge({ provider: "OPENROUTER" }).apiKey, undefined);

  const ready = { userPrompt: "x", variableName: "a", hasStoredSecret: true };
  assert.equal(getSetupProblem("GEMINI", ready), null);
  assert.equal(
    getSetupProblem("GEMINI", { ...ready, provider: "OPENROUTER" }),
    "Add a credential",
  );

  const hydrated = await hydrateNodeData(
    {
      nodeType: NodeType.GEMINI,
      userId: "u",
      data: {
        apiKey: "own-key",
        provider: "OPENROUTER",
        credentialId: "c",
      },
    },
    async ({ type }) => {
      assert.equal(type, "OPENROUTER");
      return { value: "router-key" };
    },
  );
  assert.equal(hydrated.apiKey, "router-key");
});

test("copies keep the service and settings of an AI step", () => {
  const data = {
    provider: "OPENROUTER",
    model: "google/gemini-3.6-flash",
    temperature: 0.2,
    answerAsJson: true,
  };
  assert.deepEqual(copyNodeData({ type: "GEMINI", data }), data);

  const file = (stepData: object) =>
    JSON.stringify(
      buildWorkflowFile({
        name: "AI",
        connection: [],
        nodes: [
          {
            id: "a",
            type: "GEMINI",
            position: { x: 0, y: 0 },
            data: { ...stepData, credentialId: "private" },
          },
        ],
      }),
    );
  assert.deepEqual(readWorkflowFile(file(data)).nodes[0].data, data);
  assert.throws(
    () => readWorkflowFile(file({ temperature: "hot" })),
    /can't be read: temperature/,
  );
});

test("finds the same model on the other side", () => {
  const pairs = [
    ["ANTHROPIC", "claude-sonnet-4-5", "anthropic/claude-sonnet-4.5"],
    ["ANTHROPIC", "claude-opus-5", "anthropic/claude-opus-5"],
    ["GEMINI", "gemini-3.6-flash", "google/gemini-3.6-flash"],
    ["OPENAI", "gpt-6-luna", "openai/gpt-6-luna"],
    ["MISTRAL", "mistral-large-4-0", "mistralai/mistral-large-4-0"],
    ["DEEPSEEK", "deepseek-flash", "deepseek/deepseek-v4.1-flash"],
    ["XAI", "grok-4.7", "x-ai/grok-4.7"],
  ] as const;
  for (const [provider, direct, routed] of pairs) {
    assert.equal(mapModel(direct, provider, "OPENROUTER"), routed);
    assert.equal(mapModel(routed, "OPENROUTER", provider), direct);
  }
  assert.equal(
    mapModel("claude-sonnet-4-5-20250929", "ANTHROPIC", "OPENROUTER"),
    "anthropic/claude-sonnet-4.5",
  );
  assert.equal(
    mapModel("nvidia/nemotron-3.5-lightning:free", "OPENROUTER", "OPENAI"),
    null,
  );
});

test("recognises a model by its dated ID, alias or OpenRouter variant", () => {
  const models = [
    { id: "claude-haiku-4-5-20251001", name: "a" },
    { id: "mistral-small-2603", name: "b", aliases: ["mistral-small-latest"] },
    { id: "openai/gpt-6-luna", name: "c" },
  ];
  const nameOf = (id: string) => findModel(models, id)?.name;
  assert.equal(nameOf("claude-haiku-4-5"), "a");
  assert.equal(nameOf("mistral-small-latest"), "b");
  assert.equal(nameOf("openai/gpt-6-luna:nitro"), "c");
  assert.equal(nameOf("claude-haiku-5-5"), undefined);
});

test("each service is called at its own address with its own key", async () => {
  const cases = [
    ["OPENAI", "OPENAI", "https://api.openai.com/v1/chat/completions"],
    ["GROQ", undefined, "https://api.groq.com/openai/v1/chat/completions"],
    ["MISTRAL", undefined, "https://api.mistral.ai/v1/chat/completions"],
    ["DEEPSEEK", undefined, "https://api.deepseek.com/chat/completions"],
    ["XAI", undefined, "https://api.x.ai/v1/chat/completions"],
    ["OPENROUTER", undefined, "https://openrouter.ai/api/v1/chat/completions"],
    ["OPENAI", undefined, "https://openrouter.ai/api/v1/chat/completions"],
    ["GEMINI", "OPENROUTER", "https://openrouter.ai/api/v1/chat/completions"],
    [
      "ANTHROPIC",
      "OPENROUTER",
      "https://openrouter.ai/api/v1/chat/completions",
    ],
  ] as const;
  for (const [type, provider, url] of cases) {
    const calls = stubFetch(chatReply("hello"));
    const output = await run(type, { provider });
    assert.deepEqual(output, { [getAiNodeConfig(type).outputField]: "hello" });
    assert.equal(calls[0].url, url);
    assert.equal(calls[0].headers.get("authorization"), "Bearer test-key");
    assert.equal(
      calls[0].body.model,
      getDefaultModel(type, provider ?? getAiNodeConfig(type).defaultProvider),
    );
  }
});

test("optional settings are sent only when they are set", async () => {
  for (const type of ["OPENROUTER", "GROQ", "MISTRAL"] as const) {
    const [plain] = await (async () => {
      const calls = stubFetch(chatReply("hello"));
      await run(type, {});
      return calls;
    })();
    for (const field of [
      "temperature",
      "max_tokens",
      "max_completion_tokens",
      "response_format",
    ]) {
      assert.equal(plain.body[field], undefined, `${type} ${field}`);
    }
  }

  const settings = { temperature: 0, maxOutputTokens: 500 };
  const openai = stubFetch(chatReply("hello"));
  await run("OPENAI", { provider: "OPENAI", ...settings });
  assert.equal(openai[0].body.temperature, 0);
  assert.equal(openai[0].body.max_completion_tokens, 500);
  assert.equal(openai[0].body.max_tokens, undefined);

  const mistral = stubFetch(chatReply("hello"));
  await run("MISTRAL", { ...settings, temperature: 2 });
  assert.equal(mistral[0].body.max_tokens, 500);
  assert.equal(
    mistral[0].body.temperature,
    AI_PROVIDERS.MISTRAL.maxTemperature,
  );
});

test("a JSON answer is parsed so later steps can use its fields", async () => {
  const calls = stubFetch(chatReply('```json\n{"mood":"good","score":9}\n```'));
  const output = await run("GROQ", { answerAsJson: true });
  assert.deepEqual(output.data, { mood: "good", score: 9 });
  assert.deepEqual(calls[0].body.response_format, { type: "json_object" });
  assert.match(JSON.stringify(calls[0].body.messages), /valid JSON/);
  assert.equal(summarizeStepValue("GROQ", output), "mood good, score 9");

  stubFetch(chatReply("Sure! It is good."));
  await assert.rejects(
    run("GROQ", { answerAsJson: true }),
    /Groq step: The answer is not valid JSON.*Sure! It is good/,
  );
  stubFetch(chatReply('{"mood":"go', "length"));
  await assert.rejects(
    run("GROQ", { answerAsJson: true }),
    /JSON answer was cut off/,
  );
});

test("reads JSON with text around it but not plain values", () => {
  assert.deepEqual(parseJsonAnswer('Here: {"a":[1]} Done'), { a: [1] });
  assert.deepEqual(parseJsonAnswer("[1,2]"), [1, 2]);
  assert.equal(parseJsonAnswer('"good"'), null);
  assert.equal(parseJsonAnswer("{broken"), null);
  assert.deepEqual(parseJsonAnswer("```\n[1]\n```"), [1]);
});

test("an answer full of spaces is read without freezing the server", () => {
  const startedAt = performance.now();
  assert.equal(parseJsonAnswer(`\`\`\`${" ".repeat(50_000)}x`), null);
  assert.ok(performance.now() - startedAt < 500);
});

test("later steps are offered the fields of a JSON answer", () => {
  const nodes = [
    {
      id: "a",
      type: NodeType.GEMINI,
      position: { x: 0, y: 0 },
      data: { variableName: "mood", answerAsJson: true },
    },
    { id: "b", type: NodeType.SLACK, position: { x: 1, y: 0 }, data: {} },
  ];
  const [group] = getUpstreamVariables("b", nodes, [
    { source: "a", target: "b" },
  ]);
  assert.deepEqual(
    group.variables.map(({ token }) => token),
    [
      '{{lookup mood.data "field name"}}',
      "{{json mood.data}}",
      "{{mood.geminiResponse}}",
    ],
  );
});

test("provider errors say what to do and never show the key", async () => {
  const cases: Array<[number, unknown, RegExp]> = [
    [
      401,
      { error: { message: "Incorrect API key provided: test-key" } },
      /Groq rejected the API key/,
    ],
    [
      401,
      { error: { message: "Incorrect API key provided: sk-ab***yz" } },
      /rejected the API key.*\[redacted\]/,
    ],
    [402, { error: { message: "Insufficient Balance" } }, /out of credit/],
    [
      400,
      { error: { message: "Your credit balance is too low" } },
      /Groq account is out of credit/,
    ],
    [
      403,
      { error: "Your team doesn't have any credits yet" },
      /out of credit.*any credits/,
    ],
    [
      404,
      { error: { message: "The model `m` does not exist" } },
      /"m" is not available from Groq/,
    ],
    [
      400,
      { object: "error", message: "Invalid model: m", type: "invalid_model" },
      /"m" is not available from Groq.*Invalid model/,
    ],
    [
      400,
      { error: { message: "temperature is not supported" } },
      /Clear Creativity/,
    ],
    [
      400,
      { error: { message: "max_tokens is too large" } },
      /Change Longest answer/,
    ],
    [
      400,
      { error: { message: "Rejected", code: "content_policy_violation" } },
      /Groq blocked this request/,
    ],
  ];
  for (const [status, body, expected] of cases) {
    stubFetch(body, status);
    await assert.rejects(run("GROQ", { model: "m" }), (error: Error) => {
      assert.match(error.message, expected);
      assert.doesNotMatch(error.message, /test-key|sk-ab|yz\)/);
      return true;
    });
  }
  assert.equal(
    describeAiError(new Error("bad my-secret"), {
      model: "m",
      apiKey: "my-secret",
    }),
    "bad [redacted]",
  );
});

test("the form accepts sensible settings only", () => {
  const values = {
    variableName: "a",
    credentialId: "c",
    model: "m",
    userPrompt: "x",
  };
  const isValid = (extra: object) =>
    aiNodeFormSchema.safeParse({ ...values, ...extra }).success;
  assert.ok(isValid({}));
  assert.ok(isValid({ temperature: 0, maxOutputTokens: 16 }));
  assert.ok(isValid({ temperature: undefined, answerAsJson: true }));
  assert.equal(isValid({ temperature: 3 }), false);
  assert.equal(isValid({ maxOutputTokens: 1.5 }), false);
  assert.equal(isValid({ provider: "SLACK" }), false);
});

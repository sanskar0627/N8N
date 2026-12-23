import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { APICallError, RetryError } from "ai";
import { anthropicExecutor } from "../src/features/executions/components/anthropic/executor";
import { discordExecutor } from "../src/features/executions/components/discord/executor";
import { geminiExecutor } from "../src/features/executions/components/gemini/executor";
import { openaiExecutor } from "../src/features/executions/components/openai/executor";
import { slackExecutor } from "../src/features/executions/components/slack/executor";
import { describeAiError } from "../src/features/executions/lib/ai-text";
import { getAllowedMentions } from "../src/features/executions/lib/discord-mentions";
import type { StepTools } from "../src/features/executions/types";

type Call = { url: string; body: Record<string, unknown>; init: RequestInit };

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

const stubFetch = (...responses: Array<() => Response>) => {
  const calls: Call[] = [];
  globalThis.fetch = async (input, init = {}) => {
    calls.push({
      url: String(input),
      body: JSON.parse(String(init.body)),
      init,
    });
    const next = responses[Math.min(calls.length, responses.length) - 1];
    return next();
  };
  return calls;
};

const run = <T>(
  executor: (params: never) => Promise<T>,
  data: Record<string, unknown>,
  context: Record<string, unknown> = {},
) =>
  executor({
    data: { variableName: "out", ...data },
    nodeId: "n",
    workflowId: "w",
    userId: "u",
    context,
    step: {
      run: async (_id: string, fn: () => unknown) => await fn(),
    } as unknown as StepTools,
  } as never);

const discord = { webhookUrl: "https://discord.com/api/webhooks/1/secret-abc" };
const slack = { webhookUrl: "https://hooks.slack.com/services/T/B/secret" };

test("AI nodes run without Inngest step tools", async () => {
  stubFetch(() =>
    Response.json({
      candidates: [
        {
          content: { role: "model", parts: [{ text: "hi" }] },
          finishReason: "STOP",
        },
      ],
    }),
  );
  assert.deepEqual(
    await run(geminiExecutor, { apiKey: "k", userPrompt: "{{a}}" }, { a: 1 }),
    { a: 1, out: { geminiResponse: "hi" } },
  );
});

test("every AI provider returns text without step.ai", async () => {
  const data = { apiKey: "k", userPrompt: "x" };
  stubFetch(() =>
    Response.json({
      id: "1",
      type: "message",
      role: "assistant",
      model: "m",
      content: [{ type: "text", text: "claude" }],
      stop_reason: "end_turn",
      usage: { input_tokens: 1, output_tokens: 1 },
    }),
  );
  assert.deepEqual(await run(anthropicExecutor, data), {
    out: { anthropicResponse: "claude" },
  });

  stubFetch(() =>
    Response.json({
      id: "1",
      model: "m",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: "router" },
          finish_reason: "stop",
        },
      ],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }),
  );
  assert.deepEqual(await run(openaiExecutor, data), {
    out: { openAIResponse: "router" },
  });
});

test("AI nodes report an empty prompt and an empty answer", async () => {
  await assert.rejects(
    run(geminiExecutor, { apiKey: "k", userPrompt: "{{form.name}}" }),
    /prompt is empty\. No value for \{\{form\.name\}\}/,
  );
  stubFetch(() =>
    Response.json({ candidates: [{ content: {}, finishReason: "SAFETY" }] }),
  );
  await assert.rejects(
    run(geminiExecutor, { apiKey: "k", userPrompt: "x" }),
    /returned no text \(finish reason: content-filter\)/,
  );
});

test("explains AI provider failures without leaking the key", () => {
  const failure = (statusCode: number, message: string) =>
    new APICallError({
      message,
      statusCode,
      url: "https://api.example.com",
      requestBodyValues: {},
    });
  const describe = (error: unknown) =>
    describeAiError(error, { model: "m-1", apiKey: "my-private-key" });

  const rejected = describe(failure(401, "Bad key my-private-key."));
  assert.match(rejected, /rejected the API key/);
  assert.doesNotMatch(rejected, /my-private-key/);
  assert.match(
    describe(failure(400, "API key not valid. Please pass a valid API key.")),
    /rejected the API key/,
  );
  assert.match(describe(failure(404, "nope")), /"m-1" is not available/);
  assert.match(
    describe(
      new RetryError({
        message: "Failed after 3 attempts",
        reason: "maxRetriesExceeded",
        errors: [failure(429, "quota exceeded")],
      }),
    ),
    /rate limit or quota.*quota exceeded/,
  );
  assert.match(describe(failure(503, "overloaded")), /status 503/);
});

test("Discord never pings on behalf of inserted data", async () => {
  const calls = stubFetch(() => new Response(null, { status: 204 }));
  await run(
    discordExecutor,
    { ...discord, content: "<@42> new lead: {{name}}" },
    { name: "@everyone <@7>" },
  );

  assert.deepEqual(calls[0].body, {
    content: "<@42> new lead: @everyone <@7>",
    username: "M9M",
    allowed_mentions: { parse: [], roles: [], users: ["42"] },
  });
  assert.equal(calls[0].init.redirect, "manual");
  assert.deepEqual(getAllowedMentions("@here <@&5> <@{{id}}>"), {
    parse: ["everyone", "users"],
    roles: ["5"],
  });
});

test("Slack escapes inserted data but keeps written markup", async () => {
  const calls = stubFetch(() => new Response("ok"));
  const output = await run(
    slackExecutor,
    { ...slack, content: "<https://a.dev|Open> {{name}} & co" },
    { name: "<!channel> A&B" },
  );

  assert.deepEqual(calls[0].body, {
    text: "<https://a.dev|Open> &lt;!channel&gt; A&amp;B & co",
    content: "<https://a.dev|Open> <!channel> A&B & co",
  });
  assert.deepEqual((output as Record<string, unknown>).out, {
    slackMessageContent: "<https://a.dev|Open> <!channel> A&B & co",
    slackMessageSent: true,
  });
});

test("a message is sent once unless it was rate limited", async () => {
  for (const status of [307, 500]) {
    const calls = stubFetch(
      () =>
        new Response(null, { status, headers: { location: "https://x.dev" } }),
    );
    await assert.rejects(run(slackExecutor, { ...slack, content: "x" }));
    assert.equal(calls.length, 1);
  }

  const calls = stubFetch(
    () =>
      new Response("{}", { status: 429, headers: { "retry-after": "0.01" } }),
    () => new Response(null, { status: 204 }),
  );
  await run(discordExecutor, { ...discord, content: "x" });
  assert.equal(calls.length, 2);
});

test("explains webhook failures and empty messages", async () => {
  stubFetch(() =>
    Response.json({ message: "Unknown Webhook", code: 10015 }, { status: 404 }),
  );
  await assert.rejects(
    run(discordExecutor, { ...discord, content: "x" }),
    (error: Error) =>
      /no longer exists.*Unknown Webhook/.test(error.message) &&
      !error.message.includes("secret-abc"),
  );
  await assert.rejects(
    run(discordExecutor, { ...discord, content: " {{lead.name}} " }),
    /message is empty\. No value for \{\{lead\.name\}\}/,
  );
});

test("shortens long messages without breaking an emoji", async () => {
  const calls = stubFetch(() => new Response(null, { status: 204 }));
  await run(discordExecutor, { ...discord, content: "😀".repeat(1_500) });
  const content = calls[0].body.content as string;
  assert.ok(content.length <= 2_000);
  assert.equal(content.isWellFormed(), true);
  assert.ok(content.endsWith("…"));
});

import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { getCredentialValueProblem } from "../src/features/credentials/lib/token-format";
import {
  parseAddress,
  splitAddresses,
} from "../src/features/executions/components/email/address";
import { emailExecutor } from "../src/features/executions/components/email/executor";
import { emailFormSchema } from "../src/features/executions/components/email/schema";
import { telegramExecutor } from "../src/features/executions/components/telegram/executor";
import { redactSecretsInText } from "../src/features/executions/lib/redact-execution-output";
import {
  collectTelegramChats,
  listTelegramChats,
} from "../src/features/executions/lib/telegram";
import { mergeStoredNodeData } from "../src/features/workflows/server/graph";

const TOKEN = `123456789:${"AAE".repeat(12)}`;
const KEY = "re_abcdefgh_12345678";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

type Call = {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
};

const stubFetch = (...responses: Array<() => Response>) => {
  const calls: Call[] = [];
  globalThis.fetch = async (input, init = {}) => {
    calls.push({
      url: String(input),
      headers: init.headers as Record<string, string>,
      body: JSON.parse(String(init.body)),
    });
    return responses[Math.min(calls.length, responses.length) - 1]();
  };
  return calls;
};

const run = (
  executor: (params: never) => Promise<Record<string, unknown>>,
  data: Record<string, unknown>,
  context: Record<string, unknown> = {},
) =>
  executor({
    data: { variableName: "out", ...data },
    nodeId: "node1",
    workflowId: "w",
    userId: "u",
    executionId: "run1",
    context,
    step: { run: async (_id: string, fn: () => unknown) => await fn() },
  } as never);

const telegram = { botToken: TOKEN, chatId: "42", content: "Hi {{name}}" };
const email = {
  apiKey: KEY,
  to: "ada@test.dev",
  subject: "Hello",
  content: "Hi",
};
const json =
  (body: unknown, status = 200) =>
  () =>
    Response.json(body, { status });
const rejected = (code: number, description: string, parameters = {}) =>
  json({ ok: false, error_code: code, description, parameters }, code);

test("Telegram sends plain text to the resolved chat", async () => {
  const calls = stubFetch(json({ ok: true, result: { message_id: 7 } }));
  const output = await run(
    telegramExecutor,
    { ...telegram, chatId: " {{form.chat}} ", hidePreview: true },
    { form: { chat: -100123 }, name: "*_<b>" },
  );

  assert.equal(
    calls[0].url,
    `https://api.telegram.org/bot${TOKEN}/sendMessage`,
  );
  assert.deepEqual(calls[0].body, {
    chat_id: "-100123",
    text: "Hi *_<b>",
    link_preview_options: { is_disabled: true },
  });
  assert.deepEqual(output.out, {
    telegramMessageContent: "Hi *_<b>",
    telegramMessageId: 7,
    telegramMessageSent: true,
  });

  await run(telegramExecutor, { ...telegram, content: "😀".repeat(3_000) });
  const text = calls[1].body.text as string;
  assert.ok(text.length <= 4_096 && text.isWellFormed());
});

test("Telegram failures say what to do and never show the token", async () => {
  const cases: Array<[() => Response, RegExp]> = [
    [rejected(401, "Unauthorized"), /did not accept the bot token/],
    [rejected(400, "Bad Request: chat not found"), /can't find this chat/],
    [
      rejected(403, "Forbidden: bot was blocked by the user"),
      /blocked the bot/,
    ],
    [
      rejected(403, "Forbidden: bot can't initiate conversation with a user"),
      /press Start/,
    ],
    [
      rejected(400, "Bad Request: group chat was upgraded", {
        migrate_to_chat_id: -1009,
      }),
      /new chat ID: -1009/,
    ],
    [rejected(429, "Too Many Requests", { retry_after: 600 }), /limiting/],
    [rejected(400, `odd ${TOKEN}`), /did not accept the message/],
    [
      () => {
        throw new TypeError(
          `Failed to fetch https://x/bot${TOKEN}/sendMessage`,
        );
      },
      /Could not reach Telegram/,
    ],
  ];
  for (const [response, message] of cases) {
    const calls = stubFetch(response);
    await assert.rejects(run(telegramExecutor, telegram), (error: Error) => {
      assert.match(error.message, message);
      assert.ok(!`${error.message}${error.stack}`.includes(TOKEN));
      assert.equal(error.cause, undefined);
      return true;
    });
    assert.equal(calls.length, 1);
  }
  assert.equal(
    redactSecretsInText(`https://api.telegram.org/bot${TOKEN}/getMe ${KEY}`),
    "https://api.telegram.org/bot[redacted]/getMe [redacted]",
  );
});

test("Telegram waits when asked to and stops on bad input", async () => {
  const calls = stubFetch(
    rejected(429, "Too Many Requests", { retry_after: 0.01 }),
    json({ ok: true, result: { message_id: 1 } }),
  );
  await run(telegramExecutor, telegram);
  assert.equal(calls.length, 2);

  await assert.rejects(
    run(telegramExecutor, { ...telegram, chatId: "{{form.chat}}" }),
    /Add a chat ID\. No value for \{\{form\.chat\}\}/,
  );
  await assert.rejects(
    run(telegramExecutor, { ...telegram, chatId: "ada" }),
    /A chat ID is a number/,
  );
  await assert.rejects(
    run(telegramExecutor, { ...telegram, content: "{{gone}}" }),
    /message is empty/,
  );
  await assert.rejects(
    run(telegramExecutor, { ...telegram, botToken: "x/../y" }),
    /not valid/,
  );
  assert.equal(calls.length, 2);
});

test("lists the chats that wrote to the bot, newest first", async () => {
  const chat = (id: number, rest: object) => ({
    message: { chat: { id, ...rest } },
  });
  const updates = [
    chat(1, { type: "private", first_name: "Ada", last_name: "L" }),
    chat(-2, { type: "supergroup", title: "Team" }),
    {
      update_id: 3,
      channel_post: { chat: { id: -3, type: "channel", title: "News" } },
    },
    chat(1, { type: "private", first_name: "Ada", last_name: "L" }),
    { message: { chat: { id: 9, type: "strange" } } },
    null,
  ];
  assert.deepEqual(collectTelegramChats(updates), [
    { id: "1", name: "Ada L", kind: "person" },
    { id: "-3", name: "News", kind: "channel" },
    { id: "-2", name: "Team", kind: "group" },
  ]);
  assert.deepEqual(collectTelegramChats("nope"), []);

  stubFetch(
    json({ ok: true, result: { username: "my_bot" } }),
    json({ ok: true, result: [] }),
  );
  assert.deepEqual(await listTelegramChats(TOKEN), {
    botUsername: "my_bot",
    chats: [],
  });
});

test("Email escapes the message and sends a text part", async () => {
  const calls = stubFetch(json({ id: "email_1" }));
  const output = await run(
    emailExecutor,
    {
      ...email,
      to: "{{form.email}}, Bo <bo@test.dev>; ADA@test.dev",
      subject: "Order {{form.name}}",
      content: "Hi {{form.name}}\nline\n\nnext",
      replyTo: "{{form.missing}}",
    },
    {
      form: {
        email: "ada@test.dev",
        name: "<script>\r\nBcc: evil@test.dev",
      },
    },
  );

  const { body, headers } = calls[0];
  assert.equal(headers["Idempotency-Key"], "run1/node1");
  assert.equal(headers.Authorization, `Bearer ${KEY}`);
  assert.deepEqual(body.to, ["ada@test.dev", "Bo <bo@test.dev>"]);
  assert.equal(body.from, "M9M <onboarding@resend.dev>");
  assert.equal(body.subject, "Order <script> Bcc: evil@test.dev");
  assert.equal("reply_to" in body, false);
  assert.ok(!(body.html as string).includes("<script>"));
  assert.match(body.html as string, /&lt;script&gt;<br>/);
  assert.match(body.html as string, /<p [^>]*>next<\/p>/);
  assert.match(body.text as string, /<script>/);
  assert.deepEqual(output.out, {
    emailSent: true,
    emailId: "email_1",
    emailTo: "ada@test.dev, Bo <bo@test.dev>",
    emailSubject: "Order <script> Bcc: evil@test.dev",
  });
});

test("a repeated email keeps its key, so it is delivered once", async () => {
  const calls = stubFetch(
    () => {
      throw new TypeError("fetch failed");
    },
    json({ name: "internal_server_error" }, 500),
    json({ id: "email_1" }),
  );
  await run(emailExecutor, email);
  assert.deepEqual(
    calls.map((call) => call.headers["Idempotency-Key"]),
    ["run1/node1", "run1/node1", "run1/node1"],
  );

  stubFetch(json({ name: "invalid_idempotent_request", message: "x" }, 409));
  const output = await run(emailExecutor, email);
  assert.equal((output.out as { emailSent: boolean }).emailSent, true);
});

test("Email failures and bad addresses explain the fix", async () => {
  const refuse = async (
    response: () => Response,
    message: RegExp,
    data: Record<string, unknown> = {},
  ) => {
    stubFetch(response);
    await assert.rejects(
      run(emailExecutor, { ...email, ...data }),
      (error: Error) =>
        message.test(error.message) && !error.message.includes(KEY),
    );
  };
  const failure = (status: number, name: string, message: string) =>
    json({ statusCode: status, name, message }, status);

  await refuse(
    failure(
      403,
      "validation_error",
      "You can only send testing emails to your own email address (me@test.dev).",
    ),
    /only delivers to your own address \(me@test\.dev\)/,
  );
  await refuse(
    failure(403, "validation_error", "The x.dev domain is not verified."),
    /domain in From is not verified/,
  );
  await refuse(
    failure(401, "validation_error", "API key is invalid"),
    /API key/,
  );
  await refuse(failure(429, "daily_quota_exceeded", "x"), /used up/);

  const unused = json({ id: "never" });
  await refuse(unused, /"nope" in To is not an email/, { to: "nope" });
  await refuse(unused, /nobody to send this to.*form\.email/, {
    to: "{{form.email}}",
  });
  await refuse(unused, /10 people at most, and this one has 11/, {
    to: Array.from({ length: 11 }, (_, i) => `a${i}@test.dev`).join(),
  });
  await refuse(unused, /in Reply to/, { replyTo: "nope" });
  await refuse(unused, /subject is empty/, { subject: " {{a}} " });
});

test("reads addresses strictly", () => {
  assert.equal(parseAddress(" a.b+c@x.co.uk "), "a.b+c@x.co.uk");
  assert.equal(parseAddress('"Acme, Inc" <a@x.dev>'), '"Acme, Inc" <a@x.dev>');
  assert.equal(parseAddress("Ada L <a@x.dev>"), "Ada L <a@x.dev>");
  for (const value of [
    "a@x",
    "@x.dev",
    "a b@x.dev",
    "a@x.dev\r\nBcc: b@x.dev",
    "a@x.dev, b@x.dev",
    "<a@x.dev> <b@x.dev>",
  ]) {
    assert.equal(parseAddress(value), null, value);
  }
  assert.deepEqual(splitAddresses('"A, B" <a@x.dev>;b@x.dev\n c@x.dev,'), [
    '"A, B" <a@x.dev>',
    "b@x.dev",
    "c@x.dev",
  ]);
  const values = {
    ...email,
    variableName: "e",
    credentialId: "c",
    from: "",
    replyTo: "",
  };
  assert.equal(emailFormSchema.safeParse(values).success, true);
  assert.equal(
    emailFormSchema.safeParse({ ...values, to: "a@x.dev, b" }).success,
    false,
  );
  assert.equal(
    emailFormSchema.safeParse({ ...values, from: "{{a}}" }).success,
    false,
  );
});

test("checks the shape of new credentials and never stores them in a step", () => {
  assert.equal(getCredentialValueProblem("TELEGRAM", TOKEN), null);
  assert.match(
    getCredentialValueProblem("TELEGRAM", "nope") ?? "",
    /BotFather/,
  );
  assert.equal(getCredentialValueProblem("RESEND", KEY), null);
  assert.match(getCredentialValueProblem("RESEND", "sk-1234567") ?? "", /re_/);
  assert.equal(getCredentialValueProblem("GEMINI", "anything"), null);

  assert.deepEqual(
    mergeStoredNodeData(
      { type: "TELEGRAM", data: { credentialId: "c", botToken: TOKEN } },
      undefined,
      (secret) => secret,
    ),
    { credentialId: "c" },
  );
});

import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { checkConnection } from "../src/features/credentials/lib/check-connection";

const TOKEN = `123456789:${"A".repeat(35)}`;
const DISCORD_URL = "https://discord.com/api/webhooks/1/secret-part";

const SECRETS = {
  OPENROUTER: "sk-or-v1-secret",
  ANTHROPIC: "sk-ant-secret",
  GEMINI: "AIzaSecretKey",
  TELEGRAM: TOKEN,
  RESEND: "re_secret12345",
  DISCORD: DISCORD_URL,
} as const;

const replyWith = (status: number, body: unknown = {}) =>
  mock.method(globalThis, "fetch", async () => Response.json(body, { status }));

afterEach(() => mock.restoreAll());

test("reports a working key with one read-only request", async () => {
  for (const [type, value] of Object.entries(SECRETS)) {
    const request = replyWith(200);
    const check = await checkConnection(type as keyof typeof SECRETS, value);
    const [url, init] = request.mock.calls[0].arguments as unknown as [
      string,
      RequestInit,
    ];

    assert.equal(check.status, "valid", type);
    assert.equal(request.mock.callCount(), 1);
    assert.equal(init.method ?? "GET", "GET");
    assert.equal(init.redirect, "manual");
    if (type !== "TELEGRAM" && type !== "DISCORD") {
      assert.ok(!url.includes(value));
    }
    mock.restoreAll();
  }
});

test("reports refused keys without repeating them", async () => {
  const refusals = {
    OPENROUTER: 401,
    ANTHROPIC: 401,
    GEMINI: 400,
    TELEGRAM: 401,
    RESEND: 400,
    DISCORD: 404,
  };
  for (const [type, status] of Object.entries(refusals)) {
    const service = type as keyof typeof SECRETS;
    replyWith(status, {
      error: { message: `API key not valid: ${SECRETS[service]}` },
      message: `API key is invalid: ${SECRETS[service]}`,
    });
    const check = await checkConnection(service, SECRETS[service]);
    assert.equal(check.status, "rejected", type);
    assert.ok(!check.message.includes(SECRETS[service]));
    mock.restoreAll();
  }
});

test("accepts Resend keys that can only send, but not inactive ones", async () => {
  replyWith(401, {
    name: "restricted_api_key",
    message: "This API key is restricted to only send emails.",
  });
  const sending = await checkConnection("RESEND", SECRETS.RESEND);
  assert.equal(sending.status, "valid");
  assert.match(sending.message, /only send emails/);
  mock.restoreAll();

  replyWith(403, {
    name: "restricted_api_key",
    message: "API key is not active",
  });
  const inactive = await checkConnection("RESEND", SECRETS.RESEND);
  assert.equal(inactive.status, "rejected");
});

test("doesn't blame the key when the service can't answer", async () => {
  for (const status of [302, 429, 500]) {
    replyWith(status);
    const check = await checkConnection("GEMINI", SECRETS.GEMINI);
    assert.equal(check.status, "unknown", String(status));
    mock.restoreAll();
  }
  replyWith(400, { error: { message: "User location is not supported" } });
  assert.equal(
    (await checkConnection("GEMINI", SECRETS.GEMINI)).status,
    "unknown",
  );
  mock.restoreAll();

  mock.method(globalThis, "fetch", async () => {
    throw new TypeError(`failed for ${TOKEN}`);
  });
  const offline = await checkConnection("TELEGRAM", TOKEN);
  assert.equal(offline.status, "unknown");
  assert.ok(!offline.message.includes(TOKEN));
});

test("sends nothing for Slack or for values that can't be right", async () => {
  const request = replyWith(200);
  const slack = await checkConnection(
    "SLACK",
    "https://hooks.slack.com/services/T/B/x",
  );
  const internal = await checkConnection("DISCORD", "http://127.0.0.1/admin");
  const broken = await checkConnection("ANTHROPIC", "sk-ant\nInjected: yes");

  assert.equal(slack.status, "unknown");
  assert.equal(internal.status, "rejected");
  assert.equal(broken.status, "rejected");
  assert.equal(request.mock.callCount(), 0);
});

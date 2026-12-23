import assert from "node:assert/strict";
import test from "node:test";
import { getCredentialTypeForNode } from "../src/features/credentials/config";
import {
  collectNodeCredentialRefs,
  findInvalidNodeCredentialRef,
} from "../src/features/credentials/lib/ai-credentials";
import { hydrateNodeData } from "../src/features/credentials/lib/hydrate-ai-node-data";
import {
  createCredentialSchema,
  updateCredentialSchema,
} from "../src/features/credentials/schema";
import { CredentialType, NodeType } from "../src/generated/prisma/enums";
import { encrypt } from "../src/lib/encryption";

test("maps each AI node to the matching reusable credential type", () => {
  assert.equal(
    getCredentialTypeForNode(NodeType.OPENAI),
    CredentialType.OPENROUTER,
  );
  assert.equal(
    getCredentialTypeForNode(NodeType.ANTHROPIC),
    CredentialType.ANTHROPIC,
  );
  assert.equal(
    getCredentialTypeForNode(NodeType.GEMINI),
    CredentialType.GEMINI,
  );
});

test("validates credential create and update payloads", () => {
  assert.equal(
    createCredentialSchema.safeParse({
      name: "Production OpenRouter",
      type: CredentialType.OPENROUTER,
      value: "sk-or-v1-testkey",
    }).success,
    true,
  );
  assert.equal(
    createCredentialSchema.safeParse({
      name: "x",
      type: CredentialType.OPENROUTER,
      value: "short",
    }).success,
    false,
  );
  assert.equal(
    updateCredentialSchema.safeParse({
      id: "cred_1",
      name: "Renamed key",
      value: "",
    }).success,
    true,
  );
});

test("collects only AI node credential references", () => {
  assert.deepEqual(
    collectNodeCredentialRefs([
      { type: NodeType.HTTP_REQUEST, data: { credentialId: "ignored" } },
      { type: NodeType.OPENAI, data: { credentialId: "cred_openai" } },
      { type: NodeType.GEMINI, data: { credentialId: "" } },
      { type: NodeType.ANTHROPIC, data: { credentialId: "cred_claude" } },
    ]),
    [
      { nodeType: NodeType.OPENAI, credentialId: "cred_openai" },
      { nodeType: NodeType.ANTHROPIC, credentialId: "cred_claude" },
    ],
  );
});

test("rejects missing or mismatched credentials on AI nodes", () => {
  const refs = collectNodeCredentialRefs([
    { type: NodeType.OPENAI, data: { credentialId: "cred_openai" } },
  ]);

  assert.equal(
    findInvalidNodeCredentialRef(refs, [
      { id: "cred_openai", type: CredentialType.ANTHROPIC },
    ]),
    "This credential is for a different service. Pick another one.",
  );
  assert.equal(
    findInvalidNodeCredentialRef(refs, []),
    "The credential used by a step was deleted. Pick another one.",
  );
  assert.equal(
    findInvalidNodeCredentialRef(refs, [
      { id: "cred_openai", type: CredentialType.OPENROUTER },
    ]),
    null,
  );
});

test("decrypts encrypted credentials while hydrating AI nodes", async () => {
  const previousKey = process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = "m9m-test-encryption-key";

  try {
    const hydrated = await hydrateNodeData(
      {
        nodeType: NodeType.OPENAI,
        userId: "user_1",
        data: {
          credentialId: "cred_openai",
          model: "openai/gpt-4o-mini",
        },
      },
      async () => ({ value: encrypt("sk-or-v1-hydrated") }),
    );

    assert.equal(hydrated.apiKey, "sk-or-v1-hydrated");
  } finally {
    if (previousKey === undefined) {
      delete process.env.ENCRYPTION_KEY;
    } else {
      process.env.ENCRYPTION_KEY = previousKey;
    }
  }
});

test("hydrates AI node data from a saved credential", async () => {
  const hydrated = await hydrateNodeData(
    {
      nodeType: NodeType.OPENAI,
      userId: "user_1",
      data: {
        credentialId: "cred_openai",
        model: "openai/gpt-4o-mini",
      },
    },
    async ({ id, userId, type }) => {
      assert.equal(id, "cred_openai");
      assert.equal(userId, "user_1");
      assert.equal(type, CredentialType.OPENROUTER);
      return { value: "sk-or-v1-hydrated" };
    },
  );

  assert.equal(hydrated.apiKey, "sk-or-v1-hydrated");
});

test("keeps an existing inline api key and skips credential lookup", async () => {
  const hydrated = await hydrateNodeData(
    {
      nodeType: NodeType.ANTHROPIC,
      userId: "user_1",
      data: {
        apiKey: "sk-ant-inline",
        credentialId: "cred_unused",
      },
    },
    async () => {
      throw new Error("lookup should not run");
    },
  );

  assert.equal(hydrated.apiKey, "sk-ant-inline");
});

test("fails closed when a selected credential is missing", async () => {
  await assert.rejects(
    () =>
      hydrateNodeData(
        {
          nodeType: NodeType.GEMINI,
          userId: "user_1",
          data: { credentialId: "missing" },
        },
        async () => null,
      ),
    /credential for this step was deleted/,
  );
});

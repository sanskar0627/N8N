import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, before, mock } from "node:test";
import { persistNodeSecret } from "../src/features/credentials/lib/node-secret";
import { getSetupProblem } from "../src/features/editor/lib/node-catalog";
import { httpRequestExecutor } from "../src/features/executions/components/http-request/executor";
import { savedHeaderInputSchema } from "../src/features/executions/components/http-request/saved-header";
import {
  copyNodeData,
  mergeStoredNodeData,
  toClientNodeData,
} from "../src/features/workflows/server/graph";
import {
  buildWorkflowFile,
  readWorkflowFile,
} from "../src/features/workflows/server/workflow-file";
import { NodeType } from "../src/generated/prisma/enums";

process.env.ENCRYPTION_KEY ??= "test-encryption-key-0000000000";

type Seen = { host: string; path: string; headers: http.IncomingHttpHeaders };
let seen: Seen[] = [];

const server = http.createServer((request, response) => {
  const host = String(request.headers["x-test-host"]);
  seen.push({ host, path: request.url ?? "", headers: request.headers });
  const redirects: Record<string, string> = {
    "/away": "http://8.8.8.8/echo",
    "/near": "/echo",
    "/there-and-back": "http://8.8.8.8/back",
    "/back": "http://1.1.1.1/echo",
  };
  const location = redirects[request.url ?? ""];
  if (location) {
    response.writeHead(302, { location }).end();
    return;
  }
  const { authorization, "x-key": key } = request.headers;
  const sent = authorization ?? key ?? "";
  if (request.url === "/refuse") {
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ message: `Bad key ${sent}` }));
    return;
  }
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify({
      sent,
      list: [`token ${String(sent).replace("Bearer ", "")} seen`],
      [String(sent) || "none"]: 1,
      user: "Ann",
    }),
  );
});

before(async () => {
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  const { port } = server.address() as AddressInfo;
  const original = http.request;
  mock.method(
    http,
    "request",
    (url: URL, options: http.RequestOptions, done: never) =>
      original(
        `http://127.0.0.1:${port}${url.pathname}`,
        {
          ...options,
          headers: { ...options.headers, "x-test-host": url.hostname },
          lookup: undefined,
        } as http.RequestOptions,
        done,
      ),
  );
});
after(() => {
  mock.restoreAll();
  server.close();
});

const KEY = "tkn-4f9a77c2e1";

const run = async (path: string, data: Record<string, unknown> = {}) => {
  seen = [];
  const output = await httpRequestExecutor({
    data: {
      variableName: "out",
      method: "GET",
      endpoint: `http://1.1.1.1${path}`,
      savedHeaderName: "Authorization",
      savedHeaderValue: persistNodeSecret(`Bearer ${KEY}`),
      ...data,
    },
    nodeId: "n",
    workflowId: "w",
    userId: "u",
    context: { earlier: 1 },
    step: { run: async (_id: string, work: () => unknown) => await work() },
  } as never);
  return output;
};

test("a saved key is sent, and hidden wherever the answer repeats it", async () => {
  const output = await run("/echo");
  assert.equal(seen[0].headers.authorization, `Bearer ${KEY}`);
  assert.deepEqual((output.out as Record<string, never>).httpResponse, {
    data: {
      sent: "[redacted]",
      list: ["token [redacted] seen"],
      "[redacted]": 1,
      user: "Ann",
    },
  });
  assert.equal(output.earlier, 1);
  assert.doesNotMatch(JSON.stringify(output), new RegExp(KEY));
});

test("a saved key wins over a typed header of the same name", async () => {
  await run("/echo", { headers: [{ key: "authorization", value: "old" }] });
  assert.equal(seen[0].headers.authorization, `Bearer ${KEY}`);

  await run("/echo", {
    savedHeaderName: "X-Key",
    savedHeaderValue: persistNodeSecret("plain-key"),
    headers: [{ key: "Authorization", value: "typed" }],
  });
  assert.equal(seen[0].headers["x-key"], "plain-key");
  assert.equal(seen[0].headers.authorization, "typed");
});

test("typed headers work as before without a saved key", async () => {
  const output = await run("/echo", {
    savedHeaderName: undefined,
    savedHeaderValue: undefined,
    headers: [{ key: "Authorization", value: "typed-value" }],
  });
  assert.equal(seen[0].headers.authorization, "typed-value");
  assert.match(JSON.stringify(output), /typed-value/);
});

test("a saved key stays with its own site on redirects", async () => {
  await run("/near");
  assert.equal(seen[1].headers.authorization, `Bearer ${KEY}`);

  for (const savedHeaderName of ["Authorization", "User-Agent", "Accept"]) {
    for (const path of ["/away", "/there-and-back"]) {
      await run(path, { savedHeaderName });
      assert.ok(seen.length >= 2);
      for (const { headers } of seen.slice(1)) {
        assert.ok(!JSON.stringify(headers).includes(KEY), savedHeaderName);
      }
    }
  }
});

test("errors never repeat a saved key", async () => {
  await assert.rejects(run("/refuse"), (error: Error) => {
    assert.match(error.message, /status 401.*Bad key \[redacted\]/);
    assert.ok(!error.stack?.includes(KEY));
    return true;
  });
  const { out } = await run("/refuse", { keepGoing: true });
  assert.match(
    String((out as Record<string, unknown>).error),
    /Bad key \[redacted\]/,
  );
});

test("a missing or unreadable key stops the step before anything is sent", async () => {
  const missing = { savedHeaderValue: undefined, keepGoing: true };
  await assert.rejects(run("/echo", missing), /key is missing.*add it again/);
  await assert.rejects(
    run("/echo", { savedHeaderValue: "enc:v1:a:b:c" }),
    /can't be read any more/,
  );
  assert.equal(seen.length, 0);
});

test("a pasted key is cleaned and checked", () => {
  const read = (input: { kind: string; name?: string; value: string }) =>
    savedHeaderInputSchema.safeParse({ name: "", ...input });

  assert.deepEqual(read({ kind: "bearer", value: " Bearer abcdef\n" }).data, {
    kind: "bearer",
    name: "Authorization",
    value: "abcdef",
  });
  const refused: Array<[string, string, RegExp]> = [
    ["", "abcdef", /Add the header's name/],
    ["X Key", "abcdef", /spaces/],
    ["Host", "abcdef", /filled in for you/],
    ["X-Key", "", /Paste the key/],
    ["X-Key", "{{webhook.body.key}}", /value itself/],
    ["X-Key", "ab\ncd", /can't be sent/],
  ];
  for (const [name, value, message] of refused) {
    const problem = read({ kind: "header", name, value }).error;
    assert.match(problem?.issues[0].message ?? "", message);
  }
});

const stored = {
  type: NodeType.HTTP_REQUEST,
  data: {
    variableName: "api",
    endpoint: "https://api.dev/me",
    method: "GET",
    savedHeaderName: "X-Key",
    savedHeaderValue: "encrypted-key",
  },
};

test("the browser and copies only learn the header's name", () => {
  const { savedHeaderValue: _value, ...visible } = stored.data;
  assert.deepEqual(toClientNodeData(stored), {
    ...visible,
    hasStoredSecret: true,
  });
  assert.equal(getSetupProblem(stored.type, toClientNodeData(stored)), null);

  const copy = copyNodeData(stored);
  assert.deepEqual(copy, visible);
  assert.equal(
    getSetupProblem(stored.type, copy),
    "Add the saved X-Key key again",
  );

  const file = JSON.stringify(
    buildWorkflowFile({
      name: "x",
      nodes: [{ id: "a", position: { x: 0, y: 0 }, ...stored }],
      connection: [],
    }),
  );
  assert.doesNotMatch(file, /encrypted-key/);
  const imported = readWorkflowFile(
    file.replace(
      '"savedHeaderName"',
      '"savedHeaderValue":"x","savedHeaderName"',
    ),
  );
  assert.deepEqual(imported.nodes[0].data, visible);
});

test("saving the canvas can neither set nor change a saved key", () => {
  const save = (data: Record<string, unknown>, before?: typeof stored) =>
    mergeStoredNodeData({ type: stored.type, data }, before, (key) => key);

  const forged = {
    variableName: "api",
    savedHeaderName: "X-Other",
    savedHeaderValue: "forged",
  };
  assert.deepEqual(save(forged, stored), {
    variableName: "api",
    savedHeaderName: "X-Key",
    savedHeaderValue: "encrypted-key",
  });
  assert.deepEqual(save(forged), {
    variableName: "api",
    savedHeaderName: "X-Other",
  });
  assert.deepEqual(save({ savedHeaderName: "bad name" }), {});

  const removed = { type: stored.type, data: { variableName: "api" } };
  assert.deepEqual(save(forged, removed as typeof stored), {
    variableName: "api",
  });
});

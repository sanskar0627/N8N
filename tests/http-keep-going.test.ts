import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, before, mock } from "node:test";
import { httpRequestExecutor } from "../src/features/executions/components/http-request/executor";
import { summarizeStepValue } from "../src/features/executions/lib/step-summary";

const server = http.createServer((request, response) => {
  if (request.url === "/ok") {
    response.end("fine");
  } else if (request.url === "/drop") {
    request.socket.destroy();
  } else if (request.url === "/private") {
    response.writeHead(302, { location: "http://127.0.0.1/" }).end();
  } else if (request.url === "/loop") {
    response.writeHead(302, { location: "/loop" }).end();
  } else {
    response.writeHead(503, { "content-type": "application/json" });
    response.end('{"message":"Down for maintenance"}');
  }
});

before(async () => {
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  const { port } = server.address() as AddressInfo;
  const original = http.request;
  mock.method(http, "request", (url: URL, options: object, done: never) =>
    original(
      `http://127.0.0.1:${port}${url.pathname}`,
      { ...options, lookup: undefined } as http.RequestOptions,
      done,
    ),
  );
});
after(() => {
  mock.restoreAll();
  server.close();
});

const run = async (endpoint: string, keepGoing?: boolean) => {
  const output = await httpRequestExecutor({
    data: { variableName: "out", method: "GET", endpoint, keepGoing },
    nodeId: "n",
    workflowId: "w",
    userId: "u",
    context: {},
    step: { run: async (_id: string, work: () => unknown) => await work() },
  } as never);
  return output.out as Record<string, unknown>;
};

test("a failed request ends the run unless asked to keep going", async () => {
  await assert.rejects(
    run("http://1.1.1.1/down"),
    /HTTP Request step: Request failed with status 503 \(the service is having problems\): Down/,
  );
  await assert.rejects(run("http://1.1.1.1/drop"), /closed the connection/);

  const failed = await run("http://1.1.1.1/down", true);
  assert.deepEqual(failed, {
    ok: false,
    status: 503,
    statusText: "",
    error:
      "Request failed with status 503 (the service is having problems): Down for maintenance",
    httpResponse: { data: null },
  });
  assert.match(
    summarizeStepValue("HTTP_REQUEST", failed),
    /run went on: Request failed with status 503/,
  );

  const dropped = await run("http://1.1.1.1/drop", true);
  assert.equal(dropped.status, null);
  assert.match(String(dropped.error), /^The server closed the connection/);
  assert.match(
    String((await run("http://1.1.1.1/loop", true)).error),
    /Too many redirects/,
  );
  assert.match(
    String((await run("http://nothing.invalid/", true)).error),
    /doesn't exist/,
  );
});

test("a request that worked says so either way", async () => {
  for (const keepGoing of [undefined, true]) {
    assert.deepEqual(await run("http://1.1.1.1/ok", keepGoing), {
      ok: true,
      status: 200,
      statusText: "OK",
      error: "",
      httpResponse: { data: "fine" },
    });
  }
});

test("private and invalid addresses always end the run", async () => {
  for (const url of [
    "http://127.0.0.1/",
    "http://localhost/",
    "http://1.1.1.1/private",
  ]) {
    await assert.rejects(run(url, true), /address is private/, url);
  }
  await assert.rejects(run("nope", true), /not a valid URL/);
});

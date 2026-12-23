import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, before } from "node:test";
import zlib from "node:zlib";
import {
  readErrorMessage,
  readLimitedRequestBody,
  readLimitedResponseBody,
} from "../src/features/executions/lib/limited-response";
import { pinnedRequest } from "../src/features/executions/lib/pinned-fetch";
import {
  assertSafeHttpUrl,
  isBlockedIpAddress,
} from "../src/features/executions/lib/safe-http-url";

let port = 0;
const server = http.createServer((request, response) => {
  const path = request.url ?? "";
  if (path.startsWith("/status/")) {
    response.writeHead(Number(path.slice(8))).end();
  } else if (path === "/gzip") {
    response.writeHead(200, {
      "content-type": "application/json",
      "content-encoding": "gzip",
    });
    response.end(zlib.gzipSync('{"zipped":true}'));
  } else if (path === "/bomb") {
    response.writeHead(200, { "content-encoding": "br" });
    response.end(zlib.brotliCompressSync(Buffer.alloc(50_000_000)));
  } else if (path === "/latin1") {
    response.writeHead(200, { "content-type": "text/plain; charset=latin1" });
    response.end(Buffer.from([0x63, 0x61, 0x66, 0xe9]));
  } else {
    response.end(JSON.stringify(request.headers));
  }
});

before(async () => {
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  port = (server.address() as AddressInfo).port;
});
after(() => server.close());

const get = (path: string, addresses = [{ address: "127.0.0.1", family: 4 }]) =>
  pinnedRequest(new URL(`http://api.example.com:${port}${path}`), addresses, {
    method: "GET",
    headers: new Headers(),
  });

test("handles statuses the Fetch Response class rejects", async () => {
  for (const status of [204, 205, 304, 999]) {
    const response = await get(`/status/${status}`);
    assert.equal(response.status, status);
    assert.equal(await readLimitedResponseBody(response), null);
  }
});

test("decodes compressed and non-UTF-8 responses", async () => {
  assert.deepEqual(await readLimitedResponseBody(await get("/gzip")), {
    zipped: true,
  });
  assert.equal(await readLimitedResponseBody(await get("/latin1")), "café");
});

test("limits the decompressed size", async () => {
  await assert.rejects(
    async () => readLimitedResponseBody(await get("/bomb")),
    /too large/,
  );
});

test("falls back to another address when the first is unreachable", async () => {
  const response = await get("/status/200", [
    { address: "::1", family: 6 },
    { address: "127.0.0.1", family: 4 },
  ]);
  assert.equal(response.status, 200);
});

test("blocks every non-public range, however it is written", () => {
  for (const address of [
    "::ffff:7f00:1",
    "::ffff:169.254.169.254",
    "::7f00:1",
    "64:ff9b::7f00:1",
    "64:ff9b::a00:0",
    "64:ff9b:1::1",
    "2002:7f00:1::",
    "2001:db8::1",
    "2001::1",
    "fd00::1",
    "fe80::1",
    "fe80::1%eth0",
    "fec0::1",
    "ff02::1",
    "::",
    "192.0.0.1",
    "192.0.2.1",
    "198.18.0.1",
    "198.19.255.255",
    "198.51.100.7",
    "203.0.113.9",
    "240.0.0.1",
    "255.255.255.255",
    "not-an-ip",
  ]) {
    assert.equal(isBlockedIpAddress(address), true, address);
  }
  for (const address of [
    "1.1.1.1",
    "198.20.0.1",
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
    "::ffff:8.8.8.8",
    "64:ff9b::808:808",
  ]) {
    assert.equal(isBlockedIpAddress(address), false, address);
  }
});

test("checks IP literals in URLs, including bracketed IPv6", async () => {
  for (const url of [
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://2130706433/",
    "http://0x7f.1/",
    "http://localhost./",
  ]) {
    await assert.rejects(
      () => assertSafeHttpUrl(url),
      /address is private/,
      url,
    );
  }
  const { addresses } = await assertSafeHttpUrl("http://[2606:4700::1111]/");
  assert.deepEqual(addresses, [{ address: "2606:4700::1111", family: 6 }]);
});

test("finds the reason in common API error bodies", async () => {
  const read = (body: string, type = "application/json") =>
    readErrorMessage(new Response(body, { headers: { "content-type": type } }));

  assert.equal(
    await read('{"error":{"message":"No such user"}}'),
    "No such user",
  );
  assert.equal(await read('{"errors":[{"detail":"Bad field"}]}'), "Bad field");
  assert.equal(await read("plain  reason", "text/plain"), "plain reason");
  assert.equal(
    await read("<!doctype html><title>Not Found</title><p>x", "text/html"),
    "Not Found",
  );
  assert.equal((await read("x".repeat(100_000))).length, 301);
});

test("stops reading an oversized request body with no declared length", async () => {
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      sent += 1_000;
      controller.enqueue(new Uint8Array(1_000));
    },
  });
  const request = new Request("http://localhost/", {
    method: "POST",
    body,
    duplex: "half",
  } as RequestInit);

  assert.equal(await readLimitedRequestBody(request, 10_000), null);
  assert.ok(sent < 20_000);
  assert.equal(
    await readLimitedRequestBody(
      new Request("http://localhost/", { method: "POST", body: "héllo" }),
      10,
    ),
    "héllo",
  );
});

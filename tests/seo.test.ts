import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import manifest from "../src/app/manifest";
import robots from "../src/app/robots";
import sitemap from "../src/app/sitemap";
import { getLlmsText } from "../src/components/seo/llms-text";
import {
  DEFAULT_SHARE_IMAGE,
  pageMetadata,
  withBrand,
} from "../src/components/seo/page-metadata";
import {
  breadcrumbList,
  serializeJsonLd,
  webApplication,
} from "../src/components/seo/structured-data";
import { withinTime } from "../src/features/auth/lib/within-time";
import { publicPages } from "../src/features/public/pages";
import { absoluteUrl } from "../src/lib/site";
import { config } from "../src/proxy";

const LIVE_SITE = "https://m9m.sanskarshukla.com";
const BING_CODE = "6AF50858F3D157E627AC5FAEE7C9E89E";

const loadIndexNow = async () =>
  (await import(
    new URL("../scripts/submit-indexnow.mjs", import.meta.url).href
  )) as {
    INDEXNOW_KEY: string;
    submitSitemap: (
      site: string,
      options?: { load?: typeof fetch; endpoint?: string },
    ) => Promise<string>;
  };

const readPngSize = (file: string) => {
  const bytes = readFileSync(file);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

test("the sitemap lists every public page with its own date", () => {
  const entries = sitemap();
  assert.deepEqual(
    entries.map(({ url, lastModified }) => [url, lastModified]),
    publicPages.map(({ path, updatedAt }) => [absoluteUrl(path), updatedAt]),
  );
  assert.equal(new Set(entries.map(({ url }) => url)).size, entries.length);
  for (const { path, updatedAt } of publicPages) {
    assert.match(path, /^\/[a-z0-9\-/]*$/);
    assert.match(updatedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Date.parse(updatedAt) <= Date.now() + 86_400_000, path);
  }
});

test("every route outside the app itself is a listed public page", () => {
  const routes = readdirSync("src/app", { recursive: true, encoding: "utf8" })
    .filter(
      (file) =>
        /(^|\/)page\.tsx$/.test(file) && !file.startsWith("(dashboard)"),
    )
    .map(
      (file) =>
        `/${file}`.replace(/\/\([^)]+\)/g, "").replace(/\/page\.tsx$/, "") ||
        "/",
    );
  assert.ok(routes.length >= 4);
  for (const route of routes) {
    const pattern = new RegExp(
      `^${route.replace(/\[\.\.\.[^\]]+\]/g, ".+").replace(/\[[^\]]+\]/g, "[^/]+")}$`,
    );
    assert.ok(
      publicPages.some(({ path }) => pattern.test(path)),
      `${route} is missing from publicPages`,
    );
  }
});

test("public pages and files are never sent to the login page", () => {
  const privateSections = config.matcher.map((path) => path.split("/")[1]);
  for (const { path } of publicPages) {
    assert.ok(!privateSections.includes(path.split("/")[1]), path);
  }
  assert.ok(!privateSections.includes("BingSiteAuth.xml"));
});

test("robots.txt blocks nobody and leaves noindex pages readable", () => {
  const { rules, sitemap: address } = robots();
  assert.deepEqual(rules, {
    userAgent: "*",
    allow: "/",
    disallow: ["/api/", "/monitoring"],
  });
  assert.equal(address, absoluteUrl("/sitemap.xml"));
});

test("a page keeps one title and description everywhere it is shared", () => {
  const metadata = pageMetadata({
    title: "Example",
    description: "What it is",
    path: "/example",
  });
  assert.deepEqual(metadata.title, { absolute: "Example | M9M" });
  assert.equal(metadata.alternates?.canonical, "/example");
  for (const card of [metadata.openGraph, metadata.twitter]) {
    assert.equal(card?.title, "Example | M9M");
    assert.equal(card?.description, "What it is");
    assert.equal([card?.images].flat().length, 1);
  }
  assert.equal(withBrand("How M9M works"), "How M9M works");
});

test("share images and app icons have the size they claim", () => {
  const { width, height, url } = DEFAULT_SHARE_IMAGE;
  for (const file of [url, "/og/architecture.png"]) {
    assert.deepEqual(readPngSize(`public${file}`), { width, height }, file);
  }
  for (const { src, sizes } of manifest().icons ?? []) {
    const size = readPngSize(`public${src}`);
    assert.equal(`${size.width}x${size.height}`, sizes);
  }
});

test("structured data cannot close its script tag", () => {
  const text = serializeJsonLd([
    { "@type": "Thing", name: "</script><script>alert(1)</script>" },
  ]);
  assert.ok(!text.includes("<"));
  assert.equal(
    JSON.parse(text)["@graph"][0].name,
    "</script><script>alert(1)</script>",
  );
});

test("structured data makes no claim about ratings and counts crumbs from one", () => {
  const app = webApplication({ description: "Example", path: "/example" });
  assert.ok(!("aggregateRating" in app) && !("review" in app));
  const { itemListElement } = breadcrumbList([
    { name: "Guides", path: "/guides" },
    { name: "First", path: "/guides/first" },
  ]);
  assert.deepEqual(
    (itemListElement as { position: number }[]).map(({ position }) => position),
    [1, 2],
  );
});

test("llms.txt links to every public page", () => {
  const text = getLlmsText();
  for (const { path } of publicPages) {
    assert.ok(text.includes(`](${absoluteUrl(path)})`), path);
  }
});

test("Bing can verify the site by file and by tag", () => {
  assert.equal(
    readFileSync("public/BingSiteAuth.xml", "utf8"),
    `<?xml version="1.0"?><users><user>${BING_CODE}</user></users>`,
  );
  assert.ok(
    readFileSync("src/app/layout.tsx", "utf8").includes(
      `"msvalidate.01": "${BING_CODE}"`,
    ),
  );
  assert.ok(!sitemap().some(({ url }) => url.includes("BingSiteAuth")));
});

test("IndexNow gets the sitemap addresses of the live site only", async (t) => {
  const { INDEXNOW_KEY, submitSitemap } = await loadIndexNow();
  const keyFile = `public/${INDEXNOW_KEY}.txt`;
  assert.ok(existsSync(keyFile));
  assert.equal(readFileSync(keyFile, "utf8"), INDEXNOW_KEY);

  const received: string[] = [];
  let status = 202;
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    received.push(body);
    response.writeHead(status).end();
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => server.close());
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}/indexnow`;

  const load = (async (url: string, options?: RequestInit) => {
    if (url === endpoint) return fetch(url, options);
    if (url === `${LIVE_SITE}/${INDEXNOW_KEY}.txt`) {
      return new Response(INDEXNOW_KEY);
    }
    if (url === `${LIVE_SITE}/sitemap.xml`) {
      return new Response(
        `<loc>${LIVE_SITE}/login</loc><loc>https://example.com/other</loc>`,
      );
    }
    throw new Error(`Unexpected address ${url}`);
  }) as typeof fetch;

  for (const site of ["", "http://localhost:3000", "https://example.com"]) {
    assert.match(await submitSitemap(site, { load, endpoint }), /^Skipped/);
  }
  assert.equal(received.length, 0);

  assert.match(await submitSitemap(LIVE_SITE, { load, endpoint }), /^Sent 1 /);
  assert.deepEqual(JSON.parse(received[0]), {
    host: "m9m.sanskarshukla.com",
    key: INDEXNOW_KEY,
    keyLocation: `${LIVE_SITE}/${INDEXNOW_KEY}.txt`,
    urlList: [`${LIVE_SITE}/login`],
  });

  status = 429;
  await assert.rejects(submitSitemap(LIVE_SITE, { load, endpoint }), /429/);
});

test("a slow answer is given up, a quick one is kept", async () => {
  assert.equal(await withinTime(Promise.resolve("ok"), 1000), "ok");
  await assert.rejects(withinTime(new Promise(() => {}), 10), /10 ms/);
  await assert.rejects(
    withinTime(Promise.reject(new Error("no database")), 1000),
    /no database/,
  );
});

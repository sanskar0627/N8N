import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import {
  normalizeFeedAddress,
  readFeedSchedule,
  toFeedRule,
} from "../src/features/triggers/components/rss-trigger/config";
import { fetchFeed } from "../src/features/triggers/lib/feed/fetch-feed";
import {
  findFeedLink,
  parseFeed,
} from "../src/features/triggers/lib/feed/parse-feed";
import { toPlainText } from "../src/features/triggers/lib/feed/plain-text";
import { parseXml } from "../src/features/triggers/lib/feed/xml";
import { pickNewItems } from "../src/features/triggers/server/feed-check";

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel><title>Ada &amp; Co</title><atom:link href="https://a.test/feed" rel="self"/><link>https://a.test</link>
<item><title>Older</title><link>/one</link><guid isPermaLink="false">id-1</guid><pubDate>Mon, 05 Jan 2026 10:00:00 GMT</pubDate></item>
<item><title><![CDATA[Tom & <b>Jerry</b>]]></title><guid>https://a.test/two</guid><dc:creator>Ada</dc:creator>
<description>&lt;p&gt;Hello&amp;nbsp;you&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;p&gt;Bye&lt;/p&gt;</description>
<pubDate>Tue, 06 Jan 2026 10:00:00 GMT</pubDate></item>
</channel></rss>`;

test("reads RSS 2.0, newest first, as plain text", () => {
  const feed = parseFeed(RSS, "https://a.test/feed");
  assert.equal(feed.title, "Ada & Co");
  assert.deepEqual(
    feed.items.map(({ title, link }) => [title, link]),
    [
      ["Tom & Jerry", "https://a.test/two"],
      ["Older", "https://a.test/one"],
    ],
  );
  const [latest] = feed.items;
  assert.equal(latest.author, "Ada");
  assert.equal(latest.summary, "Hello you\nBye");
  assert.equal(latest.date, "2026-01-06T10:00:00.000Z");
});

test("reads Atom, also with a prefix on every element", () => {
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Blog</title>
<entry><id>urn:1</id><title type="html">A &lt;i&gt;b&lt;/i&gt;</title><link rel="self" href="/self"/><link rel="alternate" href="/a"/>
<author><name>Lin</name></author><updated>2026-01-02T00:00:00Z</updated>
<content type="xhtml"><div><p>Deep</p><p>text</p></div></content></entry></feed>`;
  const prefixed = atom
    .replace("<feed xmlns", "<a:feed xmlns:a")
    .replaceAll(
      /<(\/?)(title|entry|id|link|author|name|updated|content)\b/g,
      "<$1a:$2",
    )
    .replace("</feed>", "</a:feed>");
  for (const xml of [atom, prefixed]) {
    const [item] = parseFeed(xml, "https://b.test/feed").items;
    assert.equal(item.title, "A b");
    assert.equal(item.link, "https://b.test/a");
    assert.equal(item.author, "Lin");
    assert.equal(item.date, "2026-01-02T00:00:00.000Z");
    assert.match(item.content, /Deep/);
  }
});

test("reads RSS 1.0 and drops links that aren't web links", () => {
  const rdf = `<rdf:RDF><channel><title>R</title></channel>
<item rdf:about="x"><title>One</title><link>javascript:alert(1)</link></item></rdf:RDF>`;
  const feed = parseFeed(rdf, "https://c.test");
  assert.equal(feed.items[0].title, "One");
  assert.equal(feed.items[0].link, "");
});

test("never loads or expands anything a feed defines itself", () => {
  const xxe = `<?xml version="1.0"?><!DOCTYPE rss [
<!ENTITY file SYSTEM "file:///etc/passwd"><!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;">
]><rss><channel><title>T</title><item><title>&file;&b;x</title></item></channel></rss>`;
  assert.equal(parseFeed(xxe, "https://d.test").items[0].title, "&file;&b;x");
});

test("hostile documents finish quickly", () => {
  const size = 2_000_000;
  const started = Date.now();
  for (const text of [
    "<a>".repeat(size / 4),
    "<".repeat(size),
    `<rss ${"a".repeat(size)}`,
    `<rss ${"a ".repeat(size / 2)}>`,
    `<rss><channel>${"<!--".repeat(size / 4)}`,
    `<rss><channel>${"<![CDATA[".repeat(size / 9)}`,
    `<rss><channel>${"&".repeat(size)}</channel></rss>`,
    `<rss><channel>${"</x>".repeat(size / 4)}</channel></rss>`,
    `<!DOCTYPE ${"[".repeat(size)}`,
  ]) {
    parseXml(text);
    findFeedLink(text, "https://e.test");
    toPlainText(text, 1_000);
  }
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 8_000, `took ${elapsed} ms`);
});

test("survives broken markup and odd characters", () => {
  const feed = parseFeed(
    `<rss><channel><title>T</title><item><title>A<br>B &#0;&#xD800;&#x41;</title></item><item><title>C`,
    "https://f.test",
  );
  assert.equal(feed.items.length, 2);
  assert.ok(!JSON.stringify(feed).includes("\\u0000"));
  assert.throws(
    () => parseFeed("<html><body>Hi</body></html>", "https://f.test"),
    /no RSS or Atom feed/,
  );
  assert.throws(() => parseFeed("", "https://f.test"), /no RSS or Atom feed/);
});

test("finds the feed a website links to", () => {
  const html = `<!doctype html><head><link rel="stylesheet" href="/x.css">
<LINK rel="alternate" type="application/rss+xml" title="Posts" href="/feed.xml?a=1&amp;b=2"></head>`;
  assert.equal(
    findFeedLink(html, "https://g.test/blog/"),
    "https://g.test/feed.xml?a=1&b=2",
  );
  assert.equal(findFeedLink("<p>none</p>", "https://g.test"), null);
});

test("new items are the unseen ones, oldest first", () => {
  const { items } = parseFeed(RSS, "https://a.test/feed");
  const titles = (seen: string[]) =>
    pickNewItems(items, new Set(seen)).map(({ title }) => title);
  assert.deepEqual(titles([]), ["Older", "Tom & Jerry"]);
  assert.deepEqual(titles([items[1].key]), ["Tom & Jerry"]);
  assert.deepEqual(titles(items.map(({ key }) => key)), []);
  const edited = parseFeed(
    RSS.replace("Older", "Edited title"),
    "https://a.test/feed",
  );
  assert.equal(edited.items[1].key, items[1].key);
});

test("addresses are tidied and private ones are refused", async () => {
  assert.equal(normalizeFeedAddress(" a.test/feed "), "https://a.test/feed");
  assert.equal(normalizeFeedAddress("feed://a.test/x"), "https://a.test/x");
  for (const bad of ["", "hello", "file:///etc/passwd", "a b.test"]) {
    assert.equal(normalizeFeedAddress(bad), null, bad);
  }
  for (const address of [
    "http://127.0.0.1/feed",
    "http://169.254.169.254/latest",
    "http://localhost.localdomain.internal/",
    "http://[::1]/feed",
  ]) {
    await assert.rejects(fetchFeed(address), /private/, address);
  }
});

test("feeds are checked every 15 minutes at most", () => {
  const read = (rule: object) =>
    readFeedSchedule({
      rule,
      timezone: "UTC",
      active: true,
      activatedAt: "2026-01-01T00:00:00.000Z",
    });
  assert.equal(read(toFeedRule(15))?.interval, 15);
  assert.equal(read(toFeedRule(60))?.interval, 60);
  assert.equal(read({ mode: "minutes", every: 5 }), null);
});

test("a redirect to a private address is refused", async (t) => {
  const server = http.createServer((_, response) => {
    response.writeHead(302, { location: "http://127.0.0.1:1/secret" });
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address() as { port: number };
  const original = http.request;
  t.mock.method(http, "request", ((_url: URL, options: object, done: never) =>
    original(
      `http://127.0.0.1:${port}/`,
      { ...options, lookup: undefined },
      done,
    )) as never);
  await assert.rejects(fetchFeed("http://93.184.216.34/feed"), /private/);
});

const address = (process.argv[2] ?? "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const TITLE_LIMIT = 65;
const DESCRIPTION_RANGE = [70, 165];
const PRIVATE_PATHS = ["/home", "/templates", "/workflows", "/settings"];
const problems = [];

const check = (ok, message) => {
  if (!ok) problems.push(message);
};

const open = (path) =>
  fetch(`${address}${path}`, {
    redirect: "manual",
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" },
    signal: AbortSignal.timeout(30_000),
  });

const waitForServer = async () => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const isUp = await open("/robots.txt").then(
      ({ ok }) => ok,
      () => false,
    );
    if (isUp) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${address} did not start`);
};

const decode = (text = "") =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const readAttributes = (tag) =>
  Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [
      name.toLowerCase(),
      decode(value),
    ]),
  );

const readHead = (html) => {
  const meta = {};
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/g)) {
    const { name, property, content } = readAttributes(tag);
    if (name ?? property) meta[name ?? property] = content;
  }
  const links = [...html.matchAll(/<link\s[^>]*>/g)].map(([tag]) =>
    readAttributes(tag),
  );
  return {
    meta,
    titles: [...html.matchAll(/<title>([^<]*)<\/title>/g)].map(([, text]) =>
      decode(text),
    ),
    canonicals: links.filter(({ rel }) => rel === "canonical"),
    structuredData: [
      ...html.matchAll(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
      ),
    ].map(([, text]) => text),
  };
};

const isJson = (text) => {
  try {
    return Boolean(JSON.parse(text));
  } catch {
    return false;
  }
};

await waitForServer();

const robots = await (await open("/robots.txt")).text();
check(
  /^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m.test(robots),
  "robots.txt has no sitemap",
);

const bingFile = await open("/BingSiteAuth.xml");
check(
  bingFile.status === 200 &&
    /xml/.test(bingFile.headers.get("content-type") ?? ""),
  "BingSiteAuth.xml does not open",
);

const sitemapResponse = await open("/sitemap.xml");
const sitemap = await sitemapResponse.text();
check(sitemapResponse.status === 200, "sitemap.xml does not open");
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
  ([, url]) => url,
);
check(pages.length > 0, "sitemap.xml is empty");
check(new Set(pages).size === pages.length, "sitemap.xml repeats a page");

const seen = { title: new Map(), description: new Map() };
const images = new Set();

for (const url of pages) {
  const { pathname, origin } = new URL(url);
  const response = await open(pathname);
  check(response.status === 200, `${pathname} answered ${response.status}`);
  if (response.status !== 200) continue;

  const { meta, titles, canonicals, structuredData } = readHead(
    await response.text(),
  );
  const [title = ""] = titles;
  const { description = "" } = meta;
  const robotsRules = `${response.headers.get("x-robots-tag") ?? ""} ${meta.robots ?? ""}`;

  check(!/noindex/.test(robotsRules), `${pathname} is hidden from search`);
  check(meta["msvalidate.01"], `${pathname} has no Bing verification`);
  check(titles.length === 1 && title, `${pathname} needs one title`);
  check(title.length <= TITLE_LIMIT, `${pathname} title is too long`);
  check(!/M9M.*\| M9M$/.test(title), `${pathname} title repeats the name`);
  check(
    description.length >= DESCRIPTION_RANGE[0] &&
      description.length <= DESCRIPTION_RANGE[1],
    `${pathname} description has ${description.length} characters`,
  );
  check(
    canonicals.length === 1 &&
      new URL(canonicals[0].href).href === new URL(url).href,
    `${pathname} canonical does not match the sitemap`,
  );
  check(meta["og:title"] === title, `${pathname} og:title differs`);
  check(meta["twitter:title"] === title, `${pathname} twitter:title differs`);
  check(
    meta["og:description"] === description &&
      meta["twitter:description"] === description,
    `${pathname} share description differs`,
  );
  check(meta["og:url"] === canonicals[0]?.href, `${pathname} og:url differs`);
  for (const name of ["og:type", "og:site_name", "og:image", "og:image:alt"]) {
    check(meta[name], `${pathname} has no ${name}`);
  }
  for (const text of structuredData) {
    check(isJson(text), `${pathname} has broken structured data`);
  }
  for (const [kind, text] of Object.entries({ title, description })) {
    const other = seen[kind].get(text);
    check(!other, `${pathname} and ${other} share a ${kind}`);
    seen[kind].set(text, pathname);
  }
  for (const image of [meta["og:image"], meta["twitter:image"]]) {
    if (image?.startsWith(origin)) images.add(new URL(image).pathname);
  }
}

for (const image of images) {
  const response = await open(image);
  const type = response.headers.get("content-type") ?? "";
  check(
    response.status === 200 && type.startsWith("image/"),
    `${image} does not open as an image`,
  );
}

for (const path of PRIVATE_PATHS) {
  const response = await open(path);
  const target = response.headers.get("location") ?? "";
  check(
    response.status === 307 && /\/login(\?|$)/.test(target),
    `${path} does not send visitors to the login page`,
  );
}

const variant = await open("/login?next=%2Ftemplates");
check(variant.status === 200, `/login?next= answered ${variant.status}`);
check(
  /noindex/.test(variant.headers.get("x-robots-tag") ?? ""),
  "/login?next= can be indexed",
);
check(
  (await open("/no-such-page")).status === 404,
  "a wrong address is not a 404",
);
check((await open("/llms.txt")).status === 200, "llms.txt does not open");

for (const problem of problems) console.error(problem);
console.log(`Checked ${pages.length} pages, ${problems.length} problems`);
process.exit(problems.length > 0 ? 1 : 0);

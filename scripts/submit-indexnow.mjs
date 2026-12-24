import { pathToFileURL } from "node:url";

export const INDEXNOW_KEY = "193c71562d2a32f1d121efc3095706ac";
const PRODUCTION_ORIGIN = "https://m9m.sanskarshukla.com";
const ENDPOINT = "https://api.indexnow.org/indexnow";
const TIMEOUT_MS = 20_000;

const read = async (load, url) => {
  const response = await load(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
};

export const submitSitemap = async (
  site,
  { load = fetch, endpoint = ENDPOINT } = {},
) => {
  if (!URL.canParse(site) || new URL(site).origin !== PRODUCTION_ORIGIN) {
    return "Skipped: this is not the live site";
  }

  const keyLocation = `${PRODUCTION_ORIGIN}/${INDEXNOW_KEY}.txt`;
  if ((await read(load, keyLocation)).trim() !== INDEXNOW_KEY) {
    throw new Error("The key file holds a different key");
  }

  const sitemap = await read(load, `${PRODUCTION_ORIGIN}/sitemap.xml`);
  const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(([, url]) => url)
    .filter((url) => url.startsWith(`${PRODUCTION_ORIGIN}/`));
  if (urlList.length === 0) return "Skipped: the sitemap has no pages";

  const response = await load(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(PRODUCTION_ORIGIN).host,
      key: INDEXNOW_KEY,
      keyLocation,
      urlList,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`IndexNow answered ${response.status}`);
  return `Sent ${urlList.length} pages, IndexNow answered ${response.status}`;
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await submitSitemap(process.argv[2] ?? "").then(console.log, (error) =>
    console.log(`Not sent: ${error.message}`),
  );
}

import { createHash } from "node:crypto";
import { shortenText, toPlainText } from "./plain-text";
import { parseXml, readTag, type XmlElement } from "./xml";

export const MAX_KNOWN_ITEMS = 500;
const MAX_TITLE = 500;
const MAX_LINK = 2_000;
const MAX_SUMMARY = 1_000;
const MAX_CONTENT = 20_000;

export type FeedItem = {
  key: string;
  title: string;
  link: string;
  summary: string;
  content: string;
  author: string;
  date: string;
};

export type Feed = { title: string; items: FeedItem[] };

export class FeedError extends Error {}

const withoutPrefix = (name: string) => name.slice(name.indexOf(":") + 1);

const find = (element: XmlElement, ...names: string[]) => {
  for (const name of names) {
    const child = element.children.find((entry) => entry.name === name);
    if (child) return child;
  }
  return undefined;
};

const findAll = (element: XmlElement, name: string) =>
  element.children.filter((child) => child.name === name);

const getInnerText = (element: XmlElement | undefined): string =>
  element
    ? [element.text, ...element.children.map(getInnerText)]
        .filter((part) => part.trim())
        .join("\n")
    : "";

const readText = (element: XmlElement, ...names: string[]) => {
  for (const name of names) {
    const value = getInnerText(find(element, name)).trim();
    if (value) return value;
  }
  return "";
};

const toWebLink = (value: string, base: string) => {
  if (!value.trim() || !URL.canParse(value.trim(), base)) return "";
  const url = new URL(value.trim(), base);
  return ["http:", "https:"].includes(url.protocol) &&
    url.href.length <= MAX_LINK
    ? url.href
    : "";
};

const toDate = (value: string) => {
  const time = Date.parse(value);
  return Number.isNaN(time) ? "" : new Date(time).toISOString();
};

const hashKey = (value: string) =>
  createHash("sha256").update(value).digest("base64url").slice(0, 12);

type RawItem = {
  id: string;
  title: string;
  link: string;
  summary: string;
  content: string;
  author: string;
  date: string;
};

const toItem = (raw: RawItem): FeedItem => {
  const title = toPlainText(raw.title, MAX_TITLE).replaceAll("\n", " ");
  const summary = toPlainText(raw.summary || raw.content, MAX_SUMMARY);
  return {
    key: hashKey(raw.id || raw.link || `${title}\n${raw.date}\n${raw.summary}`),
    title: title || shortenText(summary.split("\n")[0], 100),
    link: raw.link,
    summary,
    content: toPlainText(raw.content || raw.summary, MAX_CONTENT),
    author: toPlainText(raw.author, 200).replaceAll("\n", ", "),
    date: raw.date,
  };
};

const readRssItem = (item: XmlElement, base: string): RawItem => {
  const guid = find(item, "guid");
  const id = guid?.text.trim() ?? "";
  const isLinkId =
    guid?.attributes.ispermalink !== "false" && /^https?:\/\//i.test(id);
  return {
    id: id || item.attributes["rdf:about"] || "",
    title: readText(item, "title", "media:title"),
    link: toWebLink(readText(item, "link") || (isLinkId ? id : ""), base),
    summary: readText(item, "description", "itunes:summary"),
    content: readText(item, "content:encoded"),
    author: readText(item, "dc:creator", "author", "itunes:author"),
    date: toDate(readText(item, "pubDate", "dc:date", "published")),
  };
};

const readAtomLink = (entry: XmlElement) => {
  const links = findAll(entry, "link");
  const link =
    links.find(({ attributes }) => attributes.rel === "alternate") ??
    links.find(({ attributes }) => !attributes.rel);
  return link?.attributes.href ?? "";
};

const readAtomItem = (entry: XmlElement, base: string): RawItem => ({
  id: readText(entry, "id"),
  title: readText(entry, "title"),
  link: toWebLink(readAtomLink(entry), base),
  summary: readText(entry, "summary"),
  content: readText(entry, "content", "media:group"),
  author: findAll(entry, "author")
    .map((author) => readText(author, "name"))
    .filter(Boolean)
    .join(", "),
  date: toDate(readText(entry, "published", "updated")),
});

const removePrefix = (element: XmlElement, prefix: string) => {
  if (element.name.startsWith(prefix)) {
    element.name = element.name.slice(prefix.length);
  }
  for (const child of element.children) removePrefix(child, prefix);
};

const newestFirst = (items: RawItem[]) =>
  items.every(({ date }) => date)
    ? items
        .map((item, index) => ({ item, index }))
        .sort(
          (a, b) =>
            (a.item.date < b.item.date ? 1 : 0) -
              (a.item.date > b.item.date ? 1 : 0) || a.index - b.index,
        )
        .map(({ item }) => item)
    : items;

const withoutRepeats = (items: FeedItem[]) => {
  const seen = new Set<string>();
  return items.filter(({ key }) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const parseFeed = (xml: string, address: string): Feed => {
  const root = parseXml(xml);
  const kind = root ? withoutPrefix(root.name).toLowerCase() : "";
  if (!root || !["rss", "rdf", "feed"].includes(kind)) {
    throw new FeedError(
      "This address has no RSS or Atom feed. Look for a link called RSS or Feed on the website.",
    );
  }

  if (kind === "feed") {
    const prefix = root.name.slice(0, root.name.indexOf(":") + 1);
    if (prefix) removePrefix(root, prefix);
    const entries = findAll(root, "entry");
    return {
      title: toPlainText(readText(root, "title"), 200),
      items: withoutRepeats(
        newestFirst(entries.map((entry) => readAtomItem(entry, address)))
          .slice(0, MAX_KNOWN_ITEMS)
          .map(toItem),
      ),
    };
  }

  const channel = find(root, "channel");
  const items = [
    ...(channel ? findAll(channel, "item") : []),
    ...findAll(root, "item"),
  ];
  return {
    title: channel ? toPlainText(readText(channel, "title"), 200) : "",
    items: withoutRepeats(
      newestFirst(items.map((item) => readRssItem(item, address)))
        .slice(0, MAX_KNOWN_ITEMS)
        .map(toItem),
    ),
  };
};

const FEED_TYPES = ["application/rss+xml", "application/atom+xml"];

export const findFeedLink = (html: string, address: string): string | null => {
  let position = 0;
  while (true) {
    const start = html.indexOf("<", position);
    if (start === -1) return null;
    position = start + 1;
    if (html.slice(start + 1, start + 5).toLowerCase() !== "link") continue;
    const end = html.indexOf(">", start);
    if (end === -1) return null;
    position = end;
    const { attributes } = readTag(html.slice(start + 1, end));
    const isFeed =
      FEED_TYPES.includes(attributes.type?.toLowerCase()) &&
      /\balternate\b/i.test(attributes.rel ?? "");
    const link = isFeed ? toWebLink(attributes.href ?? "", address) : "";
    if (link) return link;
  }
};

export const buildRssData = (item: FeedItem, feedTitle: string) => ({
  rss: {
    title: item.title,
    link: item.link,
    summary: item.summary,
    content: item.content,
    date: item.date,
    author: item.author,
    feedTitle,
  },
});

export type XmlElement = {
  name: string;
  attributes: Record<string, string>;
  children: XmlElement[];
  text: string;
};

const MAX_ELEMENTS = 100_000;
const MAX_DEPTH = 100;
const MAX_ATTRIBUTES = 50;
const MAX_ENTITY_LENGTH = 12;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
  hellip: "\u2026",
  bull: "\u2022",
  middot: "\u00b7",
  laquo: "\u00ab",
  raquo: "\u00bb",
  copy: "\u00a9",
  reg: "\u00ae",
  trade: "\u2122",
  euro: "\u20ac",
  pound: "\u00a3",
  deg: "\u00b0",
  times: "\u00d7",
};

const decodeEntity = (name: string): string | null => {
  if (!name.startsWith("#")) {
    return Object.hasOwn(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name] : null;
  }
  const isHex = /^#x/i.test(name);
  const digits = name.slice(isHex ? 2 : 1);
  if (!(isHex ? /^[0-9a-f]+$/i : /^\d+$/).test(digits)) return null;
  const code = Number.parseInt(digits, isHex ? 16 : 10);
  const isUsable =
    code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
  return isUsable ? String.fromCodePoint(code) : "";
};

export const decodeEntities = (text: string) => {
  if (!text.includes("&")) return text;
  const parts: string[] = [];
  let position = 0;
  while (position < text.length) {
    const start = text.indexOf("&", position);
    if (start === -1) break;
    parts.push(text.slice(position, start));
    const name = text.slice(start + 1, start + 1 + MAX_ENTITY_LENGTH);
    const length = name.indexOf(";");
    const decoded = length > 0 ? decodeEntity(name.slice(0, length)) : null;
    parts.push(decoded ?? "&");
    position = start + (decoded === null ? 1 : length + 2);
  }
  parts.push(text.slice(position));
  return parts.join("");
};

const isSpace = (character: string) =>
  character === " " ||
  character === "\n" ||
  character === "\r" ||
  character === "\t";

const findTagEnd = (xml: string, start: number) => {
  let quote = "";
  for (let index = start; index < xml.length; index++) {
    const character = xml[index];
    if (quote) {
      if (character === quote) quote = "";
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return index;
    }
  }
  return -1;
};

const findDoctypeEnd = (xml: string, start: number) => {
  let quote = "";
  let depth = 0;
  for (let index = start; index < xml.length; index++) {
    const character = xml[index];
    if (quote) {
      if (character === quote) quote = "";
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === "[") {
      depth++;
    } else if (character === "]") {
      depth--;
    } else if (character === ">" && depth <= 0) {
      return index;
    }
  }
  return -1;
};

export const readTag = (tag: string) => {
  let index = 0;
  const skipSpaces = () => {
    while (index < tag.length && isSpace(tag[index])) index++;
  };
  const readName = () => {
    const start = index;
    while (
      index < tag.length &&
      !isSpace(tag[index]) &&
      tag[index] !== "=" &&
      tag[index] !== "/"
    ) {
      index++;
    }
    return tag.slice(start, index);
  };

  const name = readName();
  const attributes: Record<string, string> = {};
  for (let count = 0; index < tag.length && count < MAX_ATTRIBUTES; ) {
    skipSpaces();
    const key = readName();
    if (!key) {
      index++;
      continue;
    }
    count++;
    skipSpaces();
    if (tag[index] !== "=") continue;
    index++;
    skipSpaces();
    const quote = tag[index];
    if (quote !== '"' && quote !== "'") {
      const start = index;
      while (index < tag.length && !isSpace(tag[index])) index++;
      attributes[key.toLowerCase()] = decodeEntities(tag.slice(start, index));
      continue;
    }
    const end = tag.indexOf(quote, index + 1);
    const stop = end === -1 ? tag.length : end;
    attributes[key.toLowerCase()] = decodeEntities(tag.slice(index + 1, stop));
    index = stop + 1;
  }
  return { name, attributes };
};

export const parseXml = (xml: string): XmlElement | null => {
  type Open = { element: XmlElement; text: string[] };
  const top: XmlElement = { name: "", attributes: {}, children: [], text: "" };
  const stack: Open[] = [{ element: top, text: [] }];
  let elements = 0;
  let ignoredDepth = 0;
  let position = 0;

  const addText = (text: string) => {
    if (text) stack[stack.length - 1].text.push(text);
  };
  const close = () => {
    const closed = stack.pop();
    if (closed) closed.element.text = closed.text.join("");
  };
  const skipTo = (marker: string, from: number) => {
    const end = xml.indexOf(marker, from);
    position = end === -1 ? xml.length : end + marker.length;
    return end === -1 ? xml.length : end;
  };

  while (position < xml.length) {
    const start = xml.indexOf("<", position);
    if (start === -1) break;
    addText(decodeEntities(xml.slice(position, start)));

    if (xml.startsWith("<![CDATA[", start)) {
      const end = skipTo("]]>", start + 9);
      addText(xml.slice(start + 9, end));
      continue;
    }
    if (xml.startsWith("<!--", start)) {
      skipTo("-->", start + 4);
      continue;
    }
    if (xml.startsWith("<?", start)) {
      skipTo("?>", start + 2);
      continue;
    }
    const isDeclaration = xml.startsWith("<!", start);
    const end = isDeclaration
      ? findDoctypeEnd(xml, start + 2)
      : findTagEnd(xml, start + 1);
    if (end === -1) break;
    position = end + 1;
    if (isDeclaration) continue;

    if (xml[start + 1] === "/") {
      if (ignoredDepth > 0) {
        ignoredDepth--;
        continue;
      }
      const name = xml.slice(start + 2, end).trim();
      const isOpen = stack.some(
        ({ element }, index) => index > 0 && element.name === name,
      );
      while (isOpen && stack.length > 1) {
        const isMatch = stack[stack.length - 1].element.name === name;
        close();
        if (isMatch) break;
      }
      continue;
    }

    const isEmpty = xml[end - 1] === "/";
    if (ignoredDepth > 0 || stack.length > MAX_DEPTH) {
      if (!isEmpty) ignoredDepth++;
      continue;
    }
    if (++elements > MAX_ELEMENTS) break;
    const { name, attributes } = readTag(
      xml.slice(start + 1, isEmpty ? end - 1 : end),
    );
    const element: XmlElement = { name, attributes, children: [], text: "" };
    stack[stack.length - 1].element.children.push(element);
    if (!isEmpty) stack.push({ element, text: [] });
  }

  while (stack.length > 0) close();
  return top.children[0] ?? null;
};

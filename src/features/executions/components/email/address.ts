const LOCAL_PART = /^[^\s@<>,;:"()[\]\\]{1,64}$/;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/i;
const MAX_ENTRY_LENGTH = 1_000;
const NAMED_ADDRESS = /^"?([^"<>]*?)"?\s*<([^<>]*)>$/;

export const isEmailAddress = (value: string) => {
  const at = value.lastIndexOf("@");
  return (
    at > 0 &&
    value.length <= 254 &&
    LOCAL_PART.test(value.slice(0, at)) &&
    DOMAIN.test(value.slice(at + 1))
  );
};

export const toSingleLine = (value: string) =>
  value
    .replace(/[\p{Cc}\u2028\u2029]+/gu, " ")
    .replace(/ {2,}/g, " ")
    .trim();

export const parseAddress = (value: string): string | null => {
  const trimmed = toSingleLine(value);
  if (trimmed.length > MAX_ENTRY_LENGTH) return null;
  const named = trimmed.match(NAMED_ADDRESS);
  const address = (named ? named[2] : trimmed).trim();
  if (!isEmailAddress(address)) return null;

  const name = named?.[1].replaceAll("\\", "").trim();
  if (!name) return address;
  return /^[\p{L}\p{N} ._'-]+$/u.test(name)
    ? `${name} <${address}>`
    : `"${name}" <${address}>`;
};

export const splitAddresses = (value: string) =>
  (value.match(/(?:"[^"]*"|[^",;\r\n])+/g) ?? [])
    .map((entry) => entry.trim())
    .filter(Boolean);

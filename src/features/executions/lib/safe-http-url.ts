import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { NonRetriableError } from "inngest";
import type { PinnedAddress } from "./pinned-fetch";

export type SafeHttpTarget = {
  url: URL;
  addresses: PinnedAddress[];
};

const blockedNetworks = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  blockedNetworks.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const) {
  blockedNetworks.addSubnet(network, prefix, "ipv6");
}

const publicIpv6 = new BlockList();
publicIpv6.addSubnet("2000::", 3, "ipv6");

const embeddedIpv4 = new BlockList();
embeddedIpv4.addSubnet("::ffff:0:0", 96, "ipv6");
embeddedIpv4.addSubnet("64:ff9b::", 96, "ipv6");

const FORBIDDEN_HEADER_NAMES = new Set([
  "connection",
  "content-length",
  "host",
  "keep-alive",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".lan"];
const BLOCKED_HOSTS = new Set(["localhost", "metadata.google.internal"]);

export const isBlockedHostname = (hostname: string) => {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (BLOCKED_HOSTS.has(host)) {
    return true;
  }

  return BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
};

const lastIpv4 = (ip: string) => {
  const dotted = ip.match(/\d+\.\d+\.\d+\.\d+$/)?.[0];
  if (dotted) {
    return dotted;
  }

  const canonical = new URL(`http://[${ip}]`).hostname.slice(1, -1);
  const [high, low] = canonical.replace("::", ":0:").split(":").slice(-2);
  const bits = [high, low].map((group) => Number.parseInt(group || "0", 16));
  return bits.flatMap((group) => [group >> 8, group & 255]).join(".");
};

export const isBlockedIpAddress = (ip: string): boolean => {
  const version = isIP(ip);
  if (version === 4) {
    return blockedNetworks.check(ip, "ipv4");
  }
  if (version !== 6 || ip.includes("%")) {
    return true;
  }
  if (embeddedIpv4.check(ip, "ipv6")) {
    return blockedNetworks.check(lastIpv4(ip), "ipv4");
  }

  return !publicIpv6.check(ip, "ipv6") || blockedNetworks.check(ip, "ipv6");
};

export const sanitizeHttpHeaders = (headers: Record<string, string>) => {
  const sanitized: Record<string, string> = {};

  for (const [key, value] of Object.entries(headers)) {
    if (FORBIDDEN_HEADER_NAMES.has(key.toLowerCase())) {
      continue;
    }
    if (/[\r\n]/.test(key) || /[\r\n]/.test(value)) {
      continue;
    }
    sanitized[key] = value;
  }

  return sanitized;
};

export class UnknownHostError extends NonRetriableError {}

export const assertSafeHttpUrl = async (
  raw: string,
): Promise<SafeHttpTarget> => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch (error) {
    throw new NonRetriableError("HTTP Request step: This is not a valid URL.", {
      cause: error,
    });
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new NonRetriableError(
      "HTTP Request step: The URL must start with http:// or https://.",
    );
  }

  if (url.username || url.password) {
    throw new NonRetriableError(
      "HTTP Request step: The URL must not include a user name or password. Use a header instead.",
    );
  }

  if (isBlockedHostname(url.hostname)) {
    throw new NonRetriableError(
      "HTTP Request step: This address is private, so it can't be reached from here.",
    );
  }

  const literal = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(literal)) {
    if (isBlockedIpAddress(literal)) {
      throw new NonRetriableError(
        "HTTP Request step: This address is private, so it can't be reached from here.",
      );
    }
    return {
      url,
      addresses: [{ address: literal, family: isIP(literal) }],
    };
  }

  let addresses: PinnedAddress[];
  try {
    addresses = await lookup(url.hostname, { all: true });
  } catch (error) {
    throw new UnknownHostError(
      "HTTP Request step: This address doesn't exist. Check the URL for typos.",
      { cause: error },
    );
  }

  if (
    addresses.length === 0 ||
    addresses.some((entry) => isBlockedIpAddress(entry.address))
  ) {
    throw new NonRetriableError(
      "HTTP Request step: This address is private, so it can't be reached from here.",
    );
  }

  addresses.sort((a, b) => a.family - b.family);
  return { url, addresses };
};

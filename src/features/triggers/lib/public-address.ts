import { isIP } from "node:net";
import {
  isBlockedHostname,
  isBlockedIpAddress,
} from "@/features/executions/lib/safe-http-url";

export const getAppUrl = (path = "/") =>
  new URL(path, process.env.BETTER_AUTH_URL || "http://localhost:3000").href;

export const isPublicAddress = (address: string) => {
  const { protocol, hostname } = new URL(address);
  const host = hostname.replace(/^\[|\]$/g, "");
  return (
    protocol === "https:" &&
    !isBlockedHostname(host) &&
    !(isIP(host) && isBlockedIpAddress(host))
  );
};

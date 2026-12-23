import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

export const isSameSecret = (provided: string | null, expected: string) => {
  const isEqual = timingSafeEqual(digest(provided ?? ""), digest(expected));
  return isEqual && Boolean(provided) && Boolean(expected);
};

export const isBase64Signature = (
  body: Uint8Array,
  signature: string | null,
  secret: string,
) => {
  const expected = createHmac("sha256", secret || "unset")
    .update(body)
    .digest("base64");
  return isSameSecret(signature, expected) && Boolean(secret);
};

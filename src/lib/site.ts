export const SITE_URL = (
  process.env.BETTER_AUTH_URL || "https://m9m.sanskarshukla.com"
).replace(/\/+$/, "");

export const SITE_NAME = "M9M";
export const REPOSITORY_URL = "https://github.com/sanskar0627/N8N";

export const absoluteUrl = (path: string) => new URL(path, SITE_URL).href;

import { automations, getAutomationPath } from "./automations/library";
import { getIntegrationPath, integrations } from "./integrations/library";
import { PAGE_TEXTS } from "./static-pages";

export type PublicPage = {
  path: string;
  updatedAt: string;
  title?: string;
  description?: string;
};

export const CONTENT_UPDATED_AT = "2026-12-24";

const contentPages = [
  ...Object.values(PAGE_TEXTS),
  ...automations.map(({ slug, title, description }) => ({
    path: getAutomationPath(slug),
    title,
    description,
  })),
  ...integrations.map(({ slug, title, description }) => ({
    path: getIntegrationPath(slug),
    title,
    description,
  })),
];

export const publicPages: PublicPage[] = [
  ...contentPages.map(({ path, title, description }) => ({
    path,
    title,
    description,
    updatedAt: CONTENT_UPDATED_AT,
  })),
  { path: "/architecture", updatedAt: "2026-12-24" },
  { path: "/signup", updatedAt: "2026-12-23" },
  { path: "/login", updatedAt: "2026-12-23" },
  { path: "/privacy", updatedAt: "2026-12-23" },
];

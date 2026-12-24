import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

const SITE_URL = process.env.BETTER_AUTH_URL || "https://m9m.sanskarshukla.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login", "/signup", "/architecture", "/privacy"],
        disallow: [
          "/workflows/",
          "/credentials/",
          "/executions/",
          "/api/",
          "/monitoring",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

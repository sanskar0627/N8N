import type { MetadataRoute } from "next";
import { publicPages } from "@/features/public/pages";
import { absoluteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPages.map(({ path, updatedAt }) => ({
    url: absoluteUrl(path),
    lastModified: updatedAt,
  }));
}

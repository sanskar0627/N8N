import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

export interface ShareImage {
  url: string;
  width: number;
  height: number;
  alt: string;
  type: string;
}

export const DEFAULT_SHARE_IMAGE: ShareImage = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "M9M logo with the words: Visual workflow automation. Draw it. Connect it. Run it. With AI steps.",
  type: "image/png",
};

export interface PageDetails {
  title: string;
  description: string;
  path: string;
  image?: ShareImage;
  type?: "website" | "article";
}

export const withBrand = (title: string) =>
  title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;

export const shareMetadata = ({
  title,
  description,
  image = DEFAULT_SHARE_IMAGE,
  type = "website",
}: Omit<PageDetails, "path">): Pick<Metadata, "openGraph" | "twitter"> => ({
  openGraph: {
    type,
    siteName: SITE_NAME,
    locale: "en_US",
    title,
    description,
    images: [image],
  },
  twitter: {
    card: "summary_large_image",
    creator: "@sanskar0627",
    title,
    description,
    images: [{ url: image.url, alt: image.alt }],
  },
});

export const pageMetadata = (page: PageDetails): Metadata => {
  const title = withBrand(page.title);
  const { openGraph, twitter } = shareMetadata({ ...page, title });
  return {
    title: { absolute: title },
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: { ...openGraph, url: page.path },
    twitter,
  };
};

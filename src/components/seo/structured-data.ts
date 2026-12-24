import { FREE_WORKFLOW_LIMIT } from "@/config/constants";
import { absoluteUrl, REPOSITORY_URL, SITE_NAME } from "@/lib/site";

type JsonValue =
  | string
  | number
  | boolean
  | JsonValue[]
  | { [key: string]: JsonValue | undefined };

export type Thing = { "@type": string; [key: string]: JsonValue | undefined };

const PERSON_ID = absoluteUrl("/#sanskar-shukla");
const WEBSITE_ID = absoluteUrl("/#website");
const APPLICATION_ID = absoluteUrl("/#application");

export const serializeJsonLd = (things: Thing[]) =>
  JSON.stringify({
    "@context": "https://schema.org",
    "@graph": things,
  }).replace(/</g, "\\u003c");

export const person = (): Thing => ({
  "@type": "Person",
  "@id": PERSON_ID,
  name: "Sanskar Shukla",
  url: "https://sanskarshukla.com",
  sameAs: [
    "https://github.com/sanskar0627",
    "https://www.linkedin.com/in/sanskar2003",
    "https://x.com/sanskar0627",
  ],
});

export const webSite = (): Thing => ({
  "@type": "WebSite",
  "@id": WEBSITE_ID,
  name: SITE_NAME,
  url: absoluteUrl("/"),
  inLanguage: "en",
  publisher: { "@id": PERSON_ID },
});

export const webApplication = (details: {
  description: string;
  path: string;
  features?: string[];
}): Thing => ({
  "@type": "WebApplication",
  "@id": APPLICATION_ID,
  name: SITE_NAME,
  url: absoluteUrl(details.path),
  description: details.description,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Any",
  browserRequirements: "Needs a modern web browser with JavaScript",
  featureList: details.features,
  sameAs: REPOSITORY_URL,
  author: { "@id": PERSON_ID },
  offers: {
    "@type": "Offer",
    name: "Free plan",
    description: `Up to ${FREE_WORKFLOW_LIMIT} workflows`,
    price: 0,
    priceCurrency: "USD",
  },
});

export const webPage = (page: {
  title: string;
  description: string;
  path: string;
  updatedAt: string;
  type?: "WebPage" | "AboutPage" | "CollectionPage";
}): Thing => ({
  "@type": page.type ?? "WebPage",
  "@id": absoluteUrl(page.path),
  url: absoluteUrl(page.path),
  name: page.title,
  description: page.description,
  dateModified: page.updatedAt,
  inLanguage: "en",
  isPartOf: { "@id": WEBSITE_ID },
});

export const techArticle = (article: {
  title: string;
  description: string;
  path: string;
  publishedAt: string;
  updatedAt: string;
  image?: string;
}): Thing => ({
  "@type": "TechArticle",
  headline: article.title,
  description: article.description,
  url: absoluteUrl(article.path),
  mainEntityOfPage: absoluteUrl(article.path),
  image: absoluteUrl(article.image ?? "/og-image.png"),
  datePublished: article.publishedAt,
  dateModified: article.updatedAt,
  inLanguage: "en",
  author: { "@id": PERSON_ID },
  publisher: { "@id": PERSON_ID },
  isPartOf: { "@id": WEBSITE_ID },
});

export const breadcrumbList = (
  items: { name: string; path: string }[],
): Thing => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(({ name, path }, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name,
    item: absoluteUrl(path),
  })),
});

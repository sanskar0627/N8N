import { Shantell_Sans } from "next/font/google";
import { JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/components/seo/page-metadata";
import { person, techArticle, webSite } from "@/components/seo/structured-data";
import { getUpdatedAt } from "@/components/seo/updated-at";
import { boards } from "@/features/architecture/boards";
import { Explorer } from "@/features/architecture/components/explorer";
import { sketchBoard } from "@/features/architecture/lib/sketch";
import "@/features/architecture/architecture.css";

const hand = Shantell_Sans({
  variable: "--font-hand",
  subsets: ["latin"],
});

const page = {
  title: "How M9M works inside: an animated architecture drawing",
  description:
    "See how M9M runs a workflow. Follow a click, a webhook or a schedule through the system in an animated drawing, with the reasons and links to the code.",
  path: "/architecture",
  image: {
    url: "/og/architecture.png",
    width: 1200,
    height: 630,
    alt: "Hand-drawn diagram of M9M: browser, API, engine, steps, database and the apps it connects to",
    type: "image/png",
  },
};

const PUBLISHED_AT = "2026-12-24";

export const metadata = pageMetadata({ ...page, type: "article" });

const article = techArticle({
  ...page,
  image: page.image.url,
  publishedAt: PUBLISHED_AT,
  updatedAt: getUpdatedAt(page.path) ?? PUBLISHED_AT,
});

const [firstBoard, ...otherBoards] = boards;
const firstSketch = sketchBoard(firstBoard);
const otherIds = otherBoards.map(({ id }) => id);

export default function Page() {
  return (
    <div className={hand.variable}>
      <Explorer first={firstSketch} others={otherIds} />
      <JsonLd things={[article, webSite(), person()]} />
    </div>
  );
}

import type { Metadata } from "next";
import { Shantell_Sans } from "next/font/google";
import { boards } from "@/features/architecture/boards";
import { Explorer } from "@/features/architecture/components/explorer";
import { sketchBoard } from "@/features/architecture/lib/sketch";
import "@/features/architecture/architecture.css";

const hand = Shantell_Sans({
  variable: "--font-hand",
  subsets: ["latin"],
});

const title = "How M9M works inside";
const description =
  "The architecture of M9M as an animated drawing: follow a click, a webhook or a schedule through the system, with the reasons and the code.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/architecture" },
  openGraph: { title, description, url: "/architecture" },
};

const sketches = boards.map(sketchBoard);

export default function Page() {
  return (
    <div className={hand.variable}>
      <Explorer boards={sketches} />
    </div>
  );
}

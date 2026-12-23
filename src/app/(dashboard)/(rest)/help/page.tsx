import type { Metadata } from "next";
import Link from "next/link";
import { EntityContainer, EntityHeader } from "@/components/entity-components";

export const metadata: Metadata = { title: "Help" };

const linkClass =
  "rounded-sm font-medium text-foreground underline underline-offset-4";

const TOPICS = [
  {
    title: "How do I start?",
    text: "Pick a template, open it and press Run. Change any step by clicking it.",
    link: { href: "/templates", label: "See templates" },
  },
  {
    title: "A run failed. What now?",
    text: "Open the run. The failed step is marked in red and says what to fix. Change it, then run again.",
    link: { href: "/executions?status=FAILED", label: "See failed runs" },
  },
  {
    title: "How do I connect AI, Slack or email?",
    text: "Add its key or link once on the Credentials page. Each service there shows where to find it.",
    link: { href: "/credentials", label: "Open Credentials" },
  },
  {
    title: "Can it run by itself?",
    text: "Yes. Start your workflow with a Schedule step, or with a step that listens for a form, a payment or another app.",
    link: { href: "/templates?for=schedule", label: "Scheduled templates" },
  },
];

const Page = () => (
  <EntityContainer
    header={
      <EntityHeader title="Help" description="Short answers to get you going" />
    }
  >
    <div className="grid gap-3 pb-6 sm:grid-cols-2">
      {TOPICS.map(({ title, text, link }) => (
        <section
          key={title}
          aria-label={title}
          className="space-y-2 rounded-lg border bg-background p-4 text-sm sm:p-5"
        >
          <h2 className="font-medium">{title}</h2>
          <p className="text-muted-foreground">{text}</p>
          <p className="pt-1">
            <Link href={link.href} className={linkClass}>
              {link.label}
            </Link>
          </p>
        </section>
      ))}
      <p className="text-sm text-muted-foreground sm:col-span-full sm:pt-2">
        Still stuck? Contact Sanskar Shukla through{" "}
        <a href="https://sanskarshukla.com" className={linkClass}>
          sanskarshukla.com
        </a>
        . Read what we store in{" "}
        <Link href="/privacy" className={linkClass}>
          Privacy
        </Link>
        .
      </p>
    </div>
  </EntityContainer>
);

export default Page;

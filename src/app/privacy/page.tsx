import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { pageMetadata } from "@/components/seo/page-metadata";

export const metadata = pageMetadata({
  title: "Privacy at M9M: what is stored and how to delete it",
  description:
    "What M9M stores about you, how your API keys are encrypted, how long run history is kept, who else handles your data, and how to delete your account.",
  path: "/privacy",
});

const sections = [
  {
    title: "What we store",
    items: [
      "Your name, email address and profile picture. With Google or GitHub sign-in, that is all we receive from them.",
      "If you sign up with a password, a hash of it. We never store the password itself.",
      "Your workflows, their settings and the results of their runs.",
      "The last event each trigger received, so you can test a workflow with it.",
      "The address and browser of your active sessions, to keep your account safe.",
    ],
  },
  {
    title: "Keys and webhook links",
    items: [
      "API keys, tokens and webhook links you save are encrypted before they reach the database.",
      "They are used only to run your workflows and are never shown again after saving.",
    ],
  },
  {
    title: "How long we keep it",
    items: [
      "Run history is deleted after 30 days on the free plan and 90 days on Pro.",
      "Everything else stays until you delete it. Deleting your account in Settings removes all of it.",
    ],
  },
  {
    title: "Who else handles it",
    items: [
      "Neon hosts the database, Polar handles payments and Sentry receives error reports without your workflow data.",
      "When you sign in, Sentry also receives your email address so the owner of M9M is told about it.",
      "The services you connect, such as Slack or Gemini, receive the data your workflow sends them.",
      "We don't sell your data or use it for advertising.",
    ],
  },
  {
    title: "Cookies",
    items: [
      "One cookie keeps you signed in and another remembers whether the sidebar is open. A third keeps your time zone so times read right. There are no tracking cookies.",
    ],
  },
];

const Page = () => (
  <main className="min-h-svh bg-canvas px-4 py-10 sm:py-16">
    <article className="mx-auto max-w-2xl space-y-8 rounded-xl border bg-card p-6 sm:p-10">
      <header className="space-y-4">
        <Link
          href="/login"
          className="inline-flex items-center gap-2.5 rounded-md"
        >
          <BrandMark className="size-7" />
          <span className="font-semibold tracking-tight">M9M</span>
        </Link>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
          <p className="text-sm text-muted-foreground">
            Last updated 23 December 2026
          </p>
        </div>
      </header>
      {sections.map(({ title, items }) => (
        <section key={title} className="space-y-3">
          <h2 className="font-semibold">{title}</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
      <section className="space-y-3">
        <h2 className="font-semibold">Questions or removal</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          You can download your workflows and delete your account yourself in
          Settings, under Data. For anything else, contact Sanskar Shukla
          through{" "}
          <a
            href="https://sanskarshukla.com"
            className="text-foreground underline underline-offset-4"
          >
            sanskarshukla.com
          </a>
          .
        </p>
      </section>
    </article>
  </main>
);

export default Page;

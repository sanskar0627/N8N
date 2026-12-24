import { pageMetadata } from "@/components/seo/page-metadata";
import {
  CHECKED_AT,
  COMPARISON_ROWS,
  FREE_PLAN_TEXT,
  M9M_GAPS,
  N8N_LICENSE_URL,
  N8N_PRICING_URL,
  OTHER_TOOLS,
  SOURCE_CODE_URL,
} from "@/features/public/comparison";
import {
  Breadcrumbs,
  BulletList,
  ComparisonTable,
  Intro,
  PublicPage,
  Section,
  SignUpButton,
} from "@/features/public/components/page-parts";
import { PageSchema } from "@/features/public/components/page-schema";
import {
  OutsideLink,
  TextLink,
} from "@/features/public/components/public-link";
import { PAGE_TEXTS } from "@/features/public/static-pages";

export const metadata = pageMetadata(PAGE_TEXTS.comparison);

const CheckedDate = () => (
  <time dateTime={CHECKED_AT.date}>{CHECKED_AT.label}</time>
);

const Page = () => (
  <PublicPage>
    <PageSchema
      page={PAGE_TEXTS.comparison}
      crumbs={[
        { label: "M9M and n8n compared", href: PAGE_TEXTS.comparison.path },
      ]}
    />
    <Breadcrumbs current="M9M and n8n compared" />
    <Intro
      title={PAGE_TEXTS.comparison.heading}
      answer="M9M is a small, simple alternative to n8n for personal and side projects that need a few apps and AI steps. n8n is the better choice for most companies, because it has far more apps, AI agents, code steps, team features and support."
    >
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        We make M9M, so read this with that in mind. The facts about n8n come
        from its own pages, checked on <CheckedDate />. M9M is not affiliated
        with n8n, Zapier, Make or Activepieces. Their names are trademarks of
        their owners.
      </p>
      <SignUpButton label="Try M9M for free" />
    </Intro>

    <Section title="M9M and n8n side by side">
      <ComparisonTable
        label="M9M and n8n compared"
        columns={["Topic", "M9M", "n8n"]}
        rows={COMPARISON_ROWS.map(({ topic, m9m, n8n }) => ({
          name: topic,
          cells: [m9m, n8n],
        }))}
      />
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Sources: <OutsideLink href={N8N_PRICING_URL}>n8n pricing</OutsideLink>,{" "}
        <OutsideLink href={N8N_LICENSE_URL}>n8n license</OutsideLink> and the{" "}
        <OutsideLink href={SOURCE_CODE_URL}>M9M source code</OutsideLink>.
        Prices and plans change, so check the official page before you decide.
      </p>
    </Section>

    <Section title="Choose n8n when">
      <BulletList
        items={[
          "Your business depends on the workflow and you need support.",
          "You need an app that M9M does not have.",
          "You want AI agents that use tools, or your own JavaScript or Python.",
          "Several people build and change workflows together.",
          "You process long lists of items in one run.",
        ]}
      />
    </Section>

    <Section title="Choose M9M when">
      <BulletList
        items={[
          "You want a first workflow running soon, with plain words and few settings.",
          `The free hosted plan is enough for you: ${FREE_PLAN_TEXT}.`,
          "You need a small set: forms, payments, code events, feeds, chat messages, Notion, Airtable and AI.",
          "You want to use your own key for Gemini, OpenAI, Claude or a free model on OpenRouter.",
          "You are a developer and want to read a small codebase from start to end.",
        ]}
      />
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        To see if it fits, look at the{" "}
        <TextLink href="/automations">ready-made automations</TextLink> and the{" "}
        <TextLink href="/integrations">list of integrations</TextLink>.
      </p>
    </Section>

    <Section title="What M9M does not have">
      <BulletList items={M9M_GAPS} />
    </Section>

    <Section title="Can I move my n8n workflows to M9M?">
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Not by itself. M9M cannot open n8n files, and the steps are different.
        You would build the workflow again. For a small one, start from the
        closest <TextLink href="/automations">ready-made automation</TextLink>.
        If you have many workflows in n8n, staying there is usually the better
        plan.
      </p>
    </Section>

    <Section
      title="Zapier, Make and Activepieces in short"
      intro="These are also good tools, and larger than M9M. Prices are on their own pages."
    >
      <dl className="max-w-2xl space-y-4 text-sm leading-relaxed">
        {OTHER_TOOLS.map(({ name, text, url }) => (
          <div key={name}>
            <dt className="font-medium">{name}</dt>
            <dd className="text-muted-foreground">
              {text} <OutsideLink href={url}>{name} pricing</OutsideLink>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        Checked on <CheckedDate />.
      </p>
    </Section>
  </PublicPage>
);

export default Page;

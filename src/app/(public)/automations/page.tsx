import { pageMetadata } from "@/components/seo/page-metadata";
import {
  AUTOMATION_GROUPS,
  automations,
  otherTemplates,
} from "@/features/public/automations/library";
import { AutomationGrid } from "@/features/public/components/automation-card";
import {
  Breadcrumbs,
  Intro,
  PublicPage,
  Section,
  SignUpButton,
} from "@/features/public/components/page-parts";
import { PageSchema } from "@/features/public/components/page-schema";
import { TextLink } from "@/features/public/components/public-link";
import { PAGE_TEXTS } from "@/features/public/static-pages";

const { heading } = PAGE_TEXTS.automations;

export const metadata = pageMetadata(PAGE_TEXTS.automations);

const Page = () => (
  <PublicPage>
    <PageSchema
      page={PAGE_TEXTS.automations}
      crumbs={[{ label: "Automations", href: PAGE_TEXTS.automations.path }]}
      type="CollectionPage"
    />
    <Breadcrumbs current="Automations" />
    <Intro
      title={heading}
      answer={`Here are ${automations.length} complete workflows you can use in M9M. Each page shows every step with its real settings, what you need, and how to set it up. You can add a workflow to a free account or download it as a file.`}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <SignUpButton />
        <TextLink href="/integrations" className="text-sm">
          Browse by app
        </TextLink>
      </div>
    </Intro>
    {AUTOMATION_GROUPS.map((group) => (
      <Section key={group.title} title={group.title} intro={group.text}>
        <AutomationGrid automations={group.automations} />
      </Section>
    ))}
    <Section
      title="More templates inside the app"
      intro="These are small workflows for a first try. Many of them need no key. You find them under Templates after you sign up."
    >
      <ul className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        {otherTemplates.map(({ id, name, benefit }) => (
          <li key={id}>
            <span className="font-medium">
              {name.endsWith("?") ? name : `${name}.`}
            </span>{" "}
            <span className="text-muted-foreground">{benefit}</span>
          </li>
        ))}
      </ul>
    </Section>
  </PublicPage>
);

export default Page;

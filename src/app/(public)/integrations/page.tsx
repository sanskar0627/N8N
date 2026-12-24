import { pageMetadata } from "@/components/seo/page-metadata";
import { IntegrationGrid } from "@/features/public/components/integration-grid";
import {
  Breadcrumbs,
  Intro,
  PublicPage,
  Section,
  SignUpButton,
} from "@/features/public/components/page-parts";
import { PageSchema } from "@/features/public/components/page-schema";
import { TextLink } from "@/features/public/components/public-link";
import {
  getIntegrationPath,
  INTEGRATION_GROUPS,
  integrations,
} from "@/features/public/integrations/library";
import { PAGE_TEXTS } from "@/features/public/static-pages";

export const metadata = pageMetadata(PAGE_TEXTS.integrations);

const Page = () => (
  <PublicPage>
    <PageSchema
      page={PAGE_TEXTS.integrations}
      crumbs={[{ label: "Integrations", href: PAGE_TEXTS.integrations.path }]}
      type="CollectionPage"
    />
    <Breadcrumbs current="Integrations" />
    <Intro
      title={PAGE_TEXTS.integrations.heading}
      answer="M9M has its own steps for the apps and AI providers below. For anything else, use a webhook to receive data and an HTTP Request to send it. The list is short on purpose, so each guide can tell you what works and what does not."
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <SignUpButton />
        <TextLink href="/automations" className="text-sm">
          See ready-made workflows
        </TextLink>
      </div>
    </Intro>
    {INTEGRATION_GROUPS.map(({ kind, title }) => (
      <Section key={kind} title={title}>
        <IntegrationGrid
          integrations={integrations.filter((entry) => entry.kind === kind)}
        />
      </Section>
    ))}
    <Section
      title="Your app is not here?"
      intro={
        <>
          If the app can call a link, start your workflow with a{" "}
          <TextLink href={getIntegrationPath("webhook")}>webhook</TextLink>. If
          it has an API, call it with an{" "}
          <TextLink href={getIntegrationPath("http-request")}>
            HTTP Request
          </TextLink>
          . If you need many ready connections and neither of these fits, a
          larger tool is the better choice. We say which in the{" "}
          <TextLink href="/n8n-alternative">comparison</TextLink>.
        </>
      }
    />
  </PublicPage>
);

export default Page;

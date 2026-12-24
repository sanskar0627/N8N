import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/components/seo/page-metadata";
import { getSecretHelp } from "@/features/credentials/components/secret-help";
import { getNodeDefinition } from "@/features/editor/lib/node-definitions";
import { getAutomationsUsing } from "@/features/public/automations/library";
import { nameSecret, TRIGGER_SETUP } from "@/features/public/automations/setup";
import { AiProviderTable } from "@/features/public/components/ai-provider-table";
import { AutomationGrid } from "@/features/public/components/automation-card";
import {
  IntegrationGrid,
  IntegrationIcons,
} from "@/features/public/components/integration-grid";
import {
  Breadcrumbs,
  BulletList,
  Intro,
  PublicPage,
  Section,
  SignUpButton,
} from "@/features/public/components/page-parts";
import { PageSchema } from "@/features/public/components/page-schema";
import { OutsideLink } from "@/features/public/components/public-link";
import { StepOutputs } from "@/features/public/components/step-outputs";
import {
  getEventChoices,
  getKeySteps,
} from "@/features/public/integrations/facts";
import {
  findIntegration,
  getIntegrationPath,
  getRelatedIntegrations,
  integrations,
} from "@/features/public/integrations/library";

type PageProps = { params: Promise<{ slug: string }> };

const ALL_AI = "ai-models";

export const dynamicParams = false;

export const generateStaticParams = () =>
  integrations.map(({ slug }) => ({ slug }));

export const generateMetadata = async ({
  params,
}: PageProps): Promise<Metadata> => {
  const integration = findIntegration((await params).slug);
  if (!integration) notFound();
  const { slug, title, description } = integration;
  return pageMetadata({
    title,
    description,
    path: getIntegrationPath(slug),
  });
};

const Page = async ({ params }: PageProps) => {
  const integration = findIntegration((await params).slug);
  if (!integration) notFound();
  const { slug, name, title, credential, types } = integration;
  const isOverview = slug === ALL_AI;
  const triggerSetups = types.flatMap((type) => TRIGGER_SETUP[type] ?? []);
  const keySteps = credential ? getKeySteps(credential) : [];
  const secretHelp = credential ? getSecretHelp(credential) : null;
  const using = getAutomationsUsing(types);
  const events = types.flatMap(getEventChoices);

  return (
    <PublicPage>
      <PageSchema
        page={{
          title,
          description: integration.description,
          path: getIntegrationPath(slug),
        }}
        crumbs={[
          { label: "Integrations", href: "/integrations" },
          { label: name, href: getIntegrationPath(slug) },
        ]}
      />
      <Breadcrumbs
        parents={[{ label: "Integrations", href: "/integrations" }]}
        current={name}
      />
      <Intro title={title} answer={integration.answer}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <SignUpButton />
          <IntegrationIcons integration={integration} />
        </div>
      </Intro>

      {isOverview ? (
        <Section
          title="Providers, keys and first models"
          intro="The first model is the one a new step starts with. You can choose another one in the step."
        >
          <AiProviderTable />
        </Section>
      ) : (
        <Section title="What it can do in a workflow">
          <div className="space-y-6">
            {types.map((type) => {
              const definition = getNodeDefinition(type);
              return (
                definition && <StepOutputs key={type} definition={definition} />
              );
            })}
          </div>
        </Section>
      )}

      {events.length > 0 && (
        <Section
          title="Events that can start a workflow"
          intro="Tick one or more of them in the first step."
        >
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            {events.map(({ id, label, description }) => (
              <div key={id}>
                <dt className="font-medium">{label}</dt>
                <dd className="text-muted-foreground">{description}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {(triggerSetups.length > 0 || secretHelp) && (
        <Section title="How to connect it">
          <div className="max-w-2xl space-y-5 text-sm leading-relaxed">
            {triggerSetups.map((setup) => (
              <div key={setup.title} className="space-y-1">
                <h3 className="font-medium">
                  {setup.title} to start a workflow
                </h3>
                <p className="text-muted-foreground">{setup.text}</p>
              </div>
            ))}
            {secretHelp && (
              <div className="space-y-2">
                <h3 className="font-medium">
                  Get your {integration.keyOwner ?? name}{" "}
                  {nameSecret(secretHelp.label)}
                </h3>
                <ol className="list-decimal space-y-1.5 pl-5 wrap-anywhere text-muted-foreground">
                  {keySteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <OutsideLink href={secretHelp.url} className="inline-block">
                  {secretHelp.linkLabel}
                </OutsideLink>
              </div>
            )}
          </div>
        </Section>
      )}

      <Section
        title={isOverview ? "Which one to choose" : "What you can use it for"}
      >
        <BulletList items={integration.ideas} />
      </Section>

      {using.length > 0 && (
        <Section title="Ready-made automations with it">
          <AutomationGrid automations={using} />
        </Section>
      )}

      <Section title="Good to know">
        <BulletList items={integration.goodToKnow} />
      </Section>

      <Section title="What it cannot do">
        <BulletList items={integration.limits} />
      </Section>

      <Section title="Works well with">
        <IntegrationGrid integrations={getRelatedIntegrations(integration)} />
      </Section>
    </PublicPage>
  );
};

export default Page;

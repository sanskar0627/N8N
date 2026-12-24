import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/components/seo/page-metadata";
import { Button } from "@/components/ui/button";
import { FREE_WORKFLOW_LIMIT } from "@/config/constants";
import { getNodeLabel } from "@/features/editor/lib/node-definitions";
import { describeStepSettings } from "@/features/public/automations/describe-step";
import {
  automations,
  describeOrder,
  findAutomation,
  getAutomationPath,
  getDownloadPath,
  getRelatedAutomations,
  nameStep,
} from "@/features/public/automations/library";
import { getNeeds, getSetupSteps } from "@/features/public/automations/setup";
import { AutomationGrid } from "@/features/public/components/automation-card";
import {
  Breadcrumbs,
  BulletList,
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
import { StepSettings } from "@/features/public/components/step-settings";
import { WorkflowDrawing } from "@/features/public/components/workflow-drawing";

type PageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export const generateStaticParams = () =>
  automations.map(({ slug }) => ({ slug }));

export const generateMetadata = async ({
  params,
}: PageProps): Promise<Metadata> => {
  const automation = findAutomation((await params).slug);
  if (!automation) notFound();
  const { slug, title, description } = automation;
  return pageMetadata({
    title,
    description,
    path: getAutomationPath(slug),
  });
};

const Page = async ({ params }: PageProps) => {
  const automation = findAutomation((await params).slug);
  if (!automation) notFound();
  const { template, title, slug } = automation;
  const needs = getNeeds(template);
  const setupSteps = getSetupSteps(template, automation.personalize);

  return (
    <PublicPage>
      <PageSchema
        page={{
          title,
          description: automation.description,
          path: getAutomationPath(slug),
        }}
        crumbs={[
          { label: "Automations", href: "/automations" },
          { label: title, href: getAutomationPath(slug) },
        ]}
      />
      <Breadcrumbs
        parents={[{ label: "Automations", href: "/automations" }]}
        current={title}
      />
      <Intro title={title} answer={automation.answer}>
        <WorkflowDrawing template={template} />
        <div className="flex flex-wrap items-center gap-3">
          <SignUpButton label="Use it for free" />
          <Button asChild variant="outline">
            <a href={getDownloadPath(slug)} download rel="nofollow">
              <DownloadIcon aria-hidden />
              Download workflow
            </a>
          </Button>
        </div>
      </Intro>

      <Section title="When to use it">
        <BulletList items={automation.whenToUse} />
      </Section>

      <Section title="What you need before you start">
        <ul className="max-w-2xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>
            <span className="font-medium text-foreground">An M9M account.</span>{" "}
            The free plan holds {FREE_WORKFLOW_LIMIT} workflows.
          </li>
          {needs.map(({ label, detail, href }) => (
            <li key={label}>
              {href ? (
                <TextLink href={href}>{label}</TextLink>
              ) : (
                <span className="font-medium text-foreground">{label}</span>
              )}
              . {detail}
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="The steps and their settings"
        intro="This is the workflow as it is in M9M, in the order it runs. Words in double braces are filled in with real data on each run."
      >
        <ol className="space-y-6">
          {template.steps.map((step, index) => {
            const order = describeOrder(template, index);
            return (
              <li key={step.id} className="flex gap-3 sm:gap-4">
                <span
                  aria-hidden="true"
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <h3 className="text-sm font-medium">{nameStep(step)}</h3>
                    <p className="text-xs text-muted-foreground">
                      {[getNodeLabel(step.type), order]
                        .filter(Boolean)
                        .join(". ")}
                    </p>
                  </div>
                  <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                    {automation.stepNotes[step.id]}
                  </p>
                  <StepSettings settings={describeStepSettings(step)} />
                </div>
              </li>
            );
          })}
        </ol>
      </Section>

      <Section title="How to set it up">
        <ol className="max-w-2xl list-decimal space-y-4 pl-5 text-sm leading-relaxed marker:text-muted-foreground">
          {setupSteps.map(({ title: name, text, link }) => (
            <li key={name} className="pl-1">
              <span className="font-medium">{name}.</span>{" "}
              <span className="text-muted-foreground">{text}</span>
              {link && (
                <>
                  {" "}
                  <OutsideLink href={link.url}>{link.label}</OutsideLink>
                </>
              )}
            </li>
          ))}
          <li className="pl-1">
            <span className="font-medium">Try it.</span>{" "}
            <span className="text-muted-foreground">{automation.tryIt}</span>
          </li>
        </ol>
      </Section>

      <Section title="Changes to try">
        <dl className="max-w-2xl space-y-3 text-sm leading-relaxed">
          {automation.changes.map(({ title: name, text }) => (
            <div key={name}>
              <dt className="font-medium">{name}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Good to know">
        <BulletList items={automation.goodToKnow} />
      </Section>

      <Section title="Related automations">
        <AutomationGrid automations={getRelatedAutomations(automation)} />
      </Section>
    </PublicPage>
  );
};

export default Page;

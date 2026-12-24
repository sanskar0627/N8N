import { pageMetadata } from "@/components/seo/page-metadata";
import { webApplication } from "@/components/seo/structured-data";
import { FREE_SCHEDULE_LIMIT, PRO_TRIAL_DAYS } from "@/config/constants";
import {
  NODE_GROUP_LABELS,
  type NodeGroup,
  nodeDefinitions,
} from "@/features/editor/lib/node-definitions";
import {
  automations,
  findAutomation,
  getAutomationPath,
} from "@/features/public/automations/library";
import {
  FREE_PLAN_TEXT,
  M9M_GAPS,
  SOURCE_CODE_URL,
} from "@/features/public/comparison";
import { AutomationGrid } from "@/features/public/components/automation-card";
import {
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
import { WorkflowDrawing } from "@/features/public/components/workflow-drawing";
import { PAGE_TEXTS } from "@/features/public/static-pages";

export const metadata = pageMetadata(PAGE_TEXTS.overview);

const EXAMPLE = findAutomation("shopify-orders-to-slack") ?? automations[0];

const STARTERS = [
  "stripe-failed-payment-discord-alert",
  "google-forms-to-github-issues",
  "website-down-alert-telegram",
  "telegram-ai-chatbot-gemini",
].flatMap((slug) => findAutomation(slug) ?? []);

const GROUP_TEXTS: Record<NodeGroup, string> = {
  trigger: "A trigger is the event that starts a workflow.",
  ai: "Write, sort or sum up text with your own key.",
  message: "Send the result to a person or a team.",
  app: "Save the result where you work.",
  logic: "Choose a path, or pause for a moment.",
  data: "Call a web API, or put text and values together.",
};

const Page = () => (
  <PublicPage>
    <PageSchema
      page={PAGE_TEXTS.overview}
      type="AboutPage"
      more={[
        webApplication({
          description: PAGE_TEXTS.overview.description,
          path: PAGE_TEXTS.overview.path,
        }),
      ]}
    />
    <Intro
      title={PAGE_TEXTS.overview.heading}
      answer="M9M is a web app for visual workflow automation. You connect steps on a canvas, for example a new order, a check and a Slack message, and M9M runs them for you each time something happens."
    >
      <figure className="space-y-2">
        <WorkflowDrawing template={EXAMPLE.template} />
        <figcaption className="text-xs text-muted-foreground">
          An example:{" "}
          <TextLink href={getAutomationPath(EXAMPLE.slug)}>
            {EXAMPLE.title}
          </TextLink>
          . Large orders get their own message.
        </figcaption>
      </figure>
      <SignUpButton />
    </Intro>

    <Section title="Who is it for?">
      <BulletList
        items={[
          "People who do the same small task again and again, such as copying form answers or watching for new orders.",
          "Makers and small shops that want alerts in Slack, Discord, Telegram or email.",
          "Developers who want to add an AI step to a process without building a server for it.",
        ]}
      />
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        You do not have to write code. It helps if you are comfortable with
        copying a key or a link from one website to another.
      </p>
    </Section>

    <Section
      title="What can it do?"
      intro="A workflow starts with a trigger. You add steps after it, and each step can use the results of the steps before it."
    >
      <dl className="grid gap-x-8 gap-y-5 text-sm leading-relaxed sm:grid-cols-2">
        {(Object.keys(GROUP_TEXTS) as NodeGroup[]).map((group) => (
          <div key={group}>
            <dt className="font-medium">{NODE_GROUP_LABELS[group]}</dt>
            <dd className="text-muted-foreground">
              {GROUP_TEXTS[group]}{" "}
              {nodeDefinitions
                .filter((definition) => definition.group === group)
                .map(({ label }) => label)
                .join(", ")}
              .
            </dd>
          </div>
        ))}
      </dl>
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        While a workflow runs, you see on the canvas which step is working.
        Afterwards you can open the run and read the result of every step. The{" "}
        <TextLink href="/integrations">integration guides</TextLink> explain
        each app and its key.
      </p>
    </Section>

    <Section
      title="What can I build with it?"
      intro={
        <>
          Four examples to start with. There are {automations.length} in the{" "}
          <TextLink href="/automations">library of automations</TextLink>, each
          with all steps and a file to download.
        </>
      }
    >
      <AutomationGrid automations={STARTERS} />
    </Section>

    <Section title="What does it cost?">
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        You can use M9M for free. The free plan has {FREE_PLAN_TEXT}. RSS feeds
        that are on count towards the {FREE_SCHEDULE_LIMIT} schedules. Every
        account can also turn on Pro for {PRO_TRIAL_DAYS} days, once, with no
        card and no bill. AI providers and other services charge you directly
        for what you use there, and some have free models or free plans.
      </p>
    </Section>

    <Section title="How do I start?">
      <ol className="max-w-2xl list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
        <li>
          <TextLink href="/signup">Create an account</TextLink> with your email,
          Google or GitHub.
        </li>
        <li>
          Open Templates and pick one that says Works right away. It needs no
          key.
        </li>
        <li>Press Run workflow and look at the result of each step.</li>
        <li>
          Change one step, such as the city or the text, and run it again.
        </li>
        <li>Then take a template with your own apps and add their keys.</li>
      </ol>
    </Section>

    <Section title="What can it not do?">
      <BulletList items={M9M_GAPS} />
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        If you need one of these, a larger tool is the better choice. The{" "}
        <TextLink href="/n8n-alternative">comparison of M9M and n8n</TextLink>{" "}
        shows which.
      </p>
    </Section>

    <Section title="Are my keys and data safe?">
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Keys, tokens and webhook links you add are encrypted before they are
        saved, and they are not shown again. Downloaded workflows do not contain
        them. The <TextLink href="/privacy">privacy page</TextLink> lists what
        is stored and for how long.
      </p>
    </Section>

    <Section title="Who makes it, and can I see the code?">
      <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
        M9M is a side project by Sanskar Shukla. The{" "}
        <OutsideLink href={SOURCE_CODE_URL}>
          source code is public on GitHub
        </OutsideLink>
        , with instructions to run it with Docker. The{" "}
        <TextLink href="/architecture">animated architecture page</TextLink>{" "}
        shows how a run moves through the system.
      </p>
    </Section>
  </PublicPage>
);

export default Page;

import { getSecretHelp } from "@/features/credentials/components/secret-help";
import {
  getCredentialTypeForNode,
  isCredentialNodeType,
} from "@/features/credentials/config";
import {
  getTemplateNeeds,
  type TemplateStep,
  type WorkflowTemplate,
} from "@/features/workflows/templates";
import { NodeType } from "@/generated/prisma/enums";
import {
  findIntegrationForType,
  getIntegrationPath,
} from "../integrations/library";

export type SetupLink = { label: string; url: string };
export type SetupStep = { title: string; text: string; link?: SetupLink };

export const TRIGGER_SETUP: Partial<
  Record<NodeType, { title: string; text: string }>
> = {
  [NodeType.SCHEDULE_TRIGGER]: {
    title: "Set the time",
    text: "Open the first step, check the time and your time zone, then press Save and turn on.",
  },
  [NodeType.RSS_TRIGGER]: {
    title: "Choose the feed",
    text: "Open the first step and enter the address of the feed or the website. Check the latest items it shows, then press Save and turn on.",
  },
  [NodeType.GOOGLE_FORM_TRIGGER]: {
    title: "Connect your Google Form",
    text: "Open the first step and press Copy script. In your form, open the three-dot menu, choose Apps Script, paste the script and save it. Then add a trigger there with the event type On form submit, and allow access when Google asks.",
  },
  [NodeType.TYPEFORM_TRIGGER]: {
    title: "Connect your Typeform",
    text: "In Typeform, open your form, then Connect, then Webhooks, and add a webhook. Copy the address and the secret from the first step in M9M. Turn the webhook on and press Send test request.",
  },
  [NodeType.STRIPE_TRIGGER]: {
    title: "Connect Stripe",
    text: "In the Stripe Dashboard, open Webhooks and create an event destination for your account. Choose Snapshot as the payload format, because M9M cannot read thin events. Pick the events to send, choose Webhook endpoint and enter the address from the first step in M9M. Then copy the signing secret, paste it into the same step and save.",
  },
  [NodeType.SHOPIFY_TRIGGER]: {
    title: "Connect your Shopify store",
    text: "In Shopify, open Settings, Notifications, Webhooks and create a webhook in JSON format with the address from the first step in M9M. Copy the signing code that Shopify shows on that page, paste it into the step and save.",
  },
  [NodeType.GITHUB_TRIGGER]: {
    title: "Connect your GitHub repository",
    text: "On GitHub, open the repository, then Settings, Webhooks, Add webhook. Copy the address and the secret from the first step in M9M, set the content type to application/json and choose Send me everything. M9M ignores the events you did not tick.",
  },
  [NodeType.GITLAB_TRIGGER]: {
    title: "Connect your GitLab project",
    text: "On GitLab, open the project, then Settings, Webhooks, Add new webhook. Copy the address and the secret token from the first step in M9M, tick the same events as in the step and save. Then use Test to send one event.",
  },
  [NodeType.WEBHOOK_TRIGGER]: {
    title: "Copy your link",
    text: "Open the first step and copy your link. Paste it into the app, form or script that should start the workflow, wherever it asks for a webhook URL.",
  },
  [NodeType.TELEGRAM_TRIGGER]: {
    title: "Connect your bot",
    text: "Open the first step, add the token of your bot and press Connect bot. M9M tells Telegram where to send the messages.",
  },
  [NodeType.WORKFLOW_FAILED_TRIGGER]: {
    title: "Choose what to watch",
    text: "The first step watches all your workflows from the start. Open it only if you want to pick some of them.",
  },
};

const DESTINATIONS: Partial<Record<NodeType, string>> = {
  [NodeType.TELEGRAM]:
    "Send your bot a message in Telegram, then press Find my chat and choose who gets the message.",
  [NodeType.EMAIL]: "Enter your address under To.",
  [NodeType.GITHUB_ISSUE]: "Then choose the repository.",
  [NodeType.NOTION]: "Then choose the database.",
  [NodeType.AIRTABLE]: "Then choose the base and the table.",
};

const SERVICE_TITLES: Partial<Record<NodeType, string>> = {
  [NodeType.TELEGRAM]: "Telegram",
  [NodeType.EMAIL]: "Resend",
  [NodeType.GITHUB_ISSUE]: "GitHub",
  [NodeType.NOTION]: "Notion",
  [NodeType.AIRTABLE]: "Airtable",
  [NodeType.SLACK]: "Slack",
  [NodeType.DISCORD]: "Discord",
  [NodeType.GEMINI]: "Gemini",
  [NodeType.OPENROUTER]: "OpenRouter",
};

const answersSameChat = ({ type, data }: TemplateStep) =>
  type === NodeType.TELEGRAM && data.chatId !== "";

const getConnectionSteps = ({ steps }: WorkflowTemplate): SetupStep[] => {
  const seen = new Set<string>();
  return steps.slice(1).flatMap((step) => {
    const { type, data } = step;
    if (!isCredentialNodeType(type)) return [];
    const credential = getCredentialTypeForNode(type, data);
    if (seen.has(credential)) return [];
    seen.add(credential);

    if (answersSameChat(step)) return [];
    const { steps: help, linkLabel, url } = getSecretHelp(credential);
    const destination = DESTINATIONS[type];
    return [
      {
        title: `Add your ${SERVICE_TITLES[type] ?? credential} connection`,
        text: [
          `${help} Open the step "${data.stepName}" in M9M and add it there.`,
          destination,
        ]
          .filter(Boolean)
          .join(" "),
        link: { label: linkLabel, url },
      },
    ];
  });
};

export const getSetupSteps = (
  template: WorkflowTemplate,
  personalize: string | undefined,
): SetupStep[] => {
  const [{ type, data }] = template.steps;
  const setup = TRIGGER_SETUP[type];
  const help = isCredentialNodeType(type)
    ? getSecretHelp(getCredentialTypeForNode(type, data))
    : null;
  const trigger: SetupStep | undefined = setup && {
    title: setup.title,
    text: help ? `${help.steps} ${setup.text}` : setup.text,
    link: help ? { label: help.linkLabel, url: help.url } : undefined,
  };
  return [
    {
      title: "Add the workflow to your account",
      text: `Create a free M9M account, open Templates and choose "${template.name}". You can also download the file on this page and pick Import from file when you make a new workflow.`,
    },
    ...(trigger ? [trigger] : []),
    ...getConnectionSteps(template),
    ...(personalize ? [{ title: "Make it yours", text: personalize }] : []),
  ];
};

export type Need = { label: string; detail?: string; href?: string };

export const nameSecret = (label: string) =>
  label.startsWith("API")
    ? label
    : label.charAt(0).toLowerCase() + label.slice(1).replace("Token", "token");

const capitalize = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

export const getNeeds = (template: WorkflowTemplate): Need[] => {
  const needs = new Map<string, Need>();
  for (const step of template.steps) {
    const [label] = getTemplateNeeds({ ...template, steps: [step] });
    if (!label || needs.has(label)) continue;
    const integration = findIntegrationForType(step.type);
    const secret = isCredentialNodeType(step.type)
      ? getSecretHelp(getCredentialTypeForNode(step.type, step.data)).label
      : null;
    needs.set(label, {
      label: capitalize(label),
      detail: secret ? `M9M asks for its ${nameSecret(secret)}.` : undefined,
      href: integration && getIntegrationPath(integration.slug),
    });
  }
  return [...needs.values()];
};

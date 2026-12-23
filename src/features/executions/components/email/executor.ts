import { createId } from "@paralleldrive/cuid2";
import { NonRetriableError } from "inngest";
import { buildEmailHtml } from "@/features/executions/lib/email-html";
import { sendEmail } from "@/features/executions/lib/resend";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import { truncateText } from "@/features/executions/lib/webhook-message";
import type {
  NodeExecutor,
  WorkflowContext,
} from "@/features/executions/types";
import { parseAddress, splitAddresses, toSingleLine } from "./address";
import { EMAIL_CONFIG } from "./config";

type EmailData = {
  variableName?: string;
  apiKey?: string;
  to?: string;
  subject?: string;
  content?: string;
  from?: string;
  replyTo?: string;
};

const LABEL = "Email step";

const fail = (message: string) => new NonRetriableError(`${LABEL}: ${message}`);

const readAddress = (value: string, field: string) => {
  const address = parseAddress(value);
  if (!address) {
    throw fail(
      `"${truncateText(toSingleLine(value), 80)}" in ${field} is not an email address.`,
    );
  }
  return address;
};

const readRecipients = (template: string, context: WorkflowContext) => {
  const byAddress = new Map<string, string>();
  for (const entry of splitAddresses(
    resolveTemplate(template, context, "recipient"),
  )) {
    const recipient = readAddress(entry, "To");
    const key = recipient.replace(/^.*<|>$/g, "").toLowerCase();
    if (!byAddress.has(key)) byAddress.set(key, recipient);
  }

  if (byAddress.size === 0) {
    throw fail(
      `There is nobody to send this to.${describeMissingVariables(template, context)}`,
    );
  }
  if (byAddress.size > EMAIL_CONFIG.maxRecipients) {
    throw fail(
      `One email can go to ${EMAIL_CONFIG.maxRecipients} people at most, and this one has ${byAddress.size}.`,
    );
  }
  return [...byAddress.values()];
};

const readRequiredText = (
  template: string,
  context: WorkflowContext,
  field: string,
) => {
  const value = resolveTemplate(template, context, field);
  if (!value.trim()) {
    throw fail(
      `The ${field} is empty.${describeMissingVariables(template, context)}`,
    );
  }
  return value;
};

export const emailExecutor: NodeExecutor<EmailData> = async ({
  data,
  nodeId,
  context,
  step,
  signal,
  executionId,
}) => {
  const { variableName, apiKey } = data;
  if (!apiKey) {
    throw fail("Choose a Resend key in the step's settings.");
  }
  if (!variableName) {
    throw fail("Variable name is required.");
  }

  const to = readRecipients(data.to ?? "", context);
  const subject = truncateText(
    toSingleLine(readRequiredText(data.subject ?? "", context, "subject")),
    EMAIL_CONFIG.subjectMax,
  );
  const message = truncateText(
    readRequiredText(data.content ?? "", context, "message"),
    EMAIL_CONFIG.contentMax,
  );
  const from = readAddress(
    data.from?.trim() || EMAIL_CONFIG.defaultFrom,
    "From",
  );
  const replyTo = resolveTemplate(
    data.replyTo ?? "",
    context,
    "reply-to",
  ).trim();

  const email = {
    from: from.includes("<") ? from : `M9M <${from}>`,
    to,
    subject,
    text: message,
    html: buildEmailHtml(message),
    ...(replyTo ? { reply_to: readAddress(replyTo, "Reply to") } : {}),
  };

  return await step.run(nodeStepId("send-email", nodeId), async () => {
    const emailId = await sendEmail(apiKey, email, {
      label: LABEL,
      idempotencyKey: `${executionId ?? createId()}/${nodeId}`.slice(0, 256),
      signal,
    });

    return {
      ...context,
      [variableName]: {
        emailSent: true,
        emailId,
        emailTo: to.join(", "),
        emailSubject: subject,
      },
    };
  });
};

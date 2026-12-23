import { NonRetriableError } from "inngest";
import { isResendKey } from "@/features/credentials/lib/token-format";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";
import {
  postToService,
  type ServiceResponse,
} from "@/features/executions/lib/service-request";

export type OutgoingEmail = {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
  reply_to?: string;
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

const describeFailure = ({ status, body }: ServiceResponse) => {
  const name = text(body.name);
  const detail = redactSecretsInText(text(body.message)).slice(0, 300);

  if (/own email address/i.test(detail)) {
    const ownAddress = detail.match(/\(([^()\s]+@[^()\s]+)\)/)?.[1];
    return `Until you verify a domain, Resend only delivers to your own address${ownAddress ? ` (${ownAddress})` : ""}. Send it there, or verify a domain at resend.com/domains and use it in From.`;
  }
  if (/domain is not verified|verify your domain/i.test(detail)) {
    return "The domain in From is not verified. Verify it at resend.com/domains, or leave From empty while testing.";
  }
  if (
    status === 401 ||
    name === "invalid_api_key" ||
    name === "missing_api_key"
  ) {
    return "Resend did not accept the API key. Create a key with sending access and update the credential.";
  }
  if (/quota/i.test(name) || /quota/i.test(detail)) {
    return "You have used up the emails in your Resend plan for now. Wait for the limit to reset, or upgrade at resend.com.";
  }
  if (status === 429) {
    return "Too many emails were sent at once. Try again in a moment.";
  }
  if (status >= 500) {
    return "Resend is having problems right now. Try again in a few minutes.";
  }
  return `Resend did not accept the email${detail ? ` (${detail})` : ""}.`;
};

export const sendEmail = async (
  apiKey: string,
  email: OutgoingEmail,
  {
    label,
    idempotencyKey,
    signal,
  }: { label: string; idempotencyKey: string; signal?: AbortSignal },
): Promise<string | null> => {
  if (!isResendKey(apiKey)) {
    throw new NonRetriableError(
      `${label}: The saved Resend API key is not valid. Update the credential.`,
    );
  }

  const response = await postToService({
    label,
    service: "Resend",
    url: "https://api.resend.com/emails",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Idempotency-Key": idempotencyKey,
    },
    payload: email,
    signal,
    isRepeatable: (result) =>
      result === null ||
      result.status >= 500 ||
      result.body.name === "concurrent_idempotent_requests",
  });

  if (response.body.name === "invalid_idempotent_request") {
    return null;
  }
  if (!response.ok) {
    throw new NonRetriableError(`${label}: ${describeFailure(response)}`);
  }
  return text(response.body.id) || null;
};

import { APICallError, RetryError } from "ai";
import { asRecord } from "@/features/executions/lib/record";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";

type ErrorContext = { model: string; apiKey: string; provider?: string };

const text = (value: unknown) => (typeof value === "string" ? value : "");

const PARTLY_HIDDEN_KEY = /[\w-]*\*{3,}[\w-]*/g;

const readBody = (body: string | undefined) => {
  try {
    const parsed: unknown = JSON.parse(body ?? "");
    return asRecord(Array.isArray(parsed) ? parsed[0] : parsed);
  } catch {
    return {};
  }
};

const readFailure = (cause: APICallError) => {
  const body = readBody(cause.responseBody);
  const error = asRecord(body.error);
  const upstream = text(asRecord(error.metadata).raw);
  const message =
    text(error.message) ||
    text(body.error) ||
    text(body.message) ||
    text(body.detail) ||
    cause.message;
  return {
    message:
      upstream && /provider returned error/i.test(message) ? upstream : message,
    code: [error.code, error.type, error.status, body.code, body.type]
      .map(text)
      .join(" "),
  };
};

const NO_CREDIT =
  /insufficient_quota|credit balance|insufficient (?:balance|credits?|funds)|out of credit|(?:doesn't|does not) have any credits/i;
const BLOCKED =
  /content[_ ](?:policy|filter|management)|safety|moderation|flagged|prohibited/i;
const NO_MODEL =
  /model_not_found|not a valid model|invalid[_ ]model|unknown model|model\b.{0,200}\b(?:not exist|not found|decommissioned|no longer|not have access)|not have access to model|no endpoints found/i;
const TOO_LONG =
  /context[_ ](?:length|window)|prompt is too long|maximum context|too many (?:input )?tokens|input token count/i;
const LENGTH_SETTING = /max_(?:completion_|output_)?tokens|maxOutputTokens/i;
const CREATIVITY_SETTING = /temperature|sampling param/i;
const BAD_KEY = /(?:api|auth)[ _-]?key|unauthori[sz]ed|authentication/i;

const explain = (
  status: number,
  said: string,
  provider: string,
  model: string,
): string => {
  const isRefusal = status >= 400 && status < 500;
  if (status === 402 || (isRefusal && NO_CREDIT.test(said))) {
    return `Your ${provider} account is out of credit. Add credit there, or choose another model`;
  }
  if (status === 429) {
    return `The rate limit or quota of your ${provider} account was reached. Wait a bit and try again, or choose another model`;
  }
  if (status >= 500) {
    return `${provider} is having problems (status ${status}). Try again later`;
  }
  if (status === 404 || (isRefusal && NO_MODEL.test(said))) {
    return `The model "${model}" is not available from ${provider}. Open the step and choose another model`;
  }
  if (isRefusal && status !== 401 && BLOCKED.test(said)) {
    return `${provider} blocked this request because of its content rules. Change the prompt and try again`;
  }
  if (status === 401 || status === 403 || (isRefusal && BAD_KEY.test(said))) {
    return `${provider} rejected the API key. Check the credential used by this step`;
  }
  if (isRefusal && TOO_LONG.test(said)) {
    return `The prompt is too long for "${model}". Shorten it, or choose a model that can read more`;
  }
  if (isRefusal && CREATIVITY_SETTING.test(said)) {
    return `"${model}" doesn't accept this creativity setting. Clear Creativity under More options`;
  }
  if (isRefusal && LENGTH_SETTING.test(said)) {
    return `"${model}" doesn't accept this answer length. Change Longest answer under More options`;
  }
  return `${provider} refused the request`;
};

export const describeAiError = (
  error: unknown,
  { model, apiKey, provider = "The provider" }: ErrorContext,
): string => {
  const clean = (value: string) =>
    redactSecretsInText(value.replaceAll(apiKey, "[redacted]"))
      .replace(PARTLY_HIDDEN_KEY, "[redacted]")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\.$/, "")
      .slice(0, 300)
      .toWellFormed();

  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (!APICallError.isInstance(cause)) {
    return cause instanceof Error && cause.message
      ? clean(cause.message)
      : "The request failed";
  }
  if (cause.statusCode === undefined) {
    return `Could not reach ${provider}. Try again in a moment`;
  }

  const { message, code } = readFailure(cause);
  const detail = clean(message);
  const summary = explain(
    cause.statusCode,
    `${message} ${code}`,
    provider,
    model,
  );
  return detail ? `${summary} (${detail})` : summary;
};

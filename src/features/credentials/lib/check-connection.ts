import { readLimitedBytes } from "@/features/executions/lib/limited-response";
import { asRecord } from "@/features/executions/lib/record";
import { CredentialType } from "@/generated/prisma/enums";
import type { SupportedCredentialType } from "../config";
import type { ConnectionCheck } from "../types";
import { getCredentialValueProblem } from "./token-format";

const TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 262_144;

type Reply = { status: number; body: Record<string, unknown> };

type Probe = {
  service: string;
  url: (value: string) => string;
  headers?: (value: string) => Record<string, string>;
  rejection: string;
  isRejected: (reply: Reply) => boolean;
  describeLimited?: (reply: Reply) => string | null;
};

const text = (value: unknown) => (typeof value === "string" ? value : "");

const bearer = (value: string) => ({ Authorization: `Bearer ${value}` });

const hasStatus =
  (...statuses: number[]) =>
  ({ status }: Reply) =>
    statuses.includes(status);

const PROBES: Record<
  Exclude<SupportedCredentialType, typeof CredentialType.SLACK>,
  Probe
> = {
  [CredentialType.OPENROUTER]: {
    service: "OpenRouter",
    url: () => "https://openrouter.ai/api/v1/key",
    headers: bearer,
    isRejected: hasStatus(401, 403),
    rejection: "OpenRouter didn't accept this key. Create a new one.",
  },
  [CredentialType.ANTHROPIC]: {
    service: "Anthropic",
    url: () => "https://api.anthropic.com/v1/models?limit=1",
    headers: (value) => ({
      "x-api-key": value,
      "anthropic-version": "2023-06-01",
    }),
    isRejected: hasStatus(401, 403),
    rejection: "Anthropic didn't accept this key. Create a new one.",
  },
  [CredentialType.GEMINI]: {
    service: "Google",
    url: () =>
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
    headers: (value) => ({ "x-goog-api-key": value }),
    isRejected: ({ status, body }) =>
      status === 401 ||
      status === 403 ||
      (status === 400 && /api key/i.test(text(asRecord(body.error).message))),
    rejection: "Google didn't accept this key. Create a new one.",
  },
  [CredentialType.TELEGRAM]: {
    service: "Telegram",
    url: (value) => `https://api.telegram.org/bot${value}/getMe`,
    isRejected: hasStatus(401, 404),
    rejection:
      "Telegram didn't accept this token. Copy it again from @BotFather.",
  },
  [CredentialType.RESEND]: {
    service: "Resend",
    url: () => "https://api.resend.com/domains",
    headers: bearer,
    describeLimited: ({ status, body }) =>
      status === 401 && /only send emails/i.test(text(body.message))
        ? "Works. This key can only send emails, which is all you need."
        : null,
    isRejected: hasStatus(400, 401, 403),
    rejection: "Resend didn't accept this key. Create a new one.",
  },
  [CredentialType.OPENAI]: {
    service: "OpenAI",
    url: () => "https://api.openai.com/v1/models",
    headers: bearer,
    isRejected: hasStatus(401, 403),
    rejection: "OpenAI didn't accept this key. Create a new one.",
  },
  [CredentialType.GROQ]: {
    service: "Groq",
    url: () => "https://api.groq.com/openai/v1/models",
    headers: bearer,
    isRejected: hasStatus(401, 403),
    rejection: "Groq didn't accept this key. Create a new one.",
  },
  [CredentialType.MISTRAL]: {
    service: "Mistral",
    url: () => "https://api.mistral.ai/v1/models",
    headers: bearer,
    isRejected: hasStatus(401, 403),
    rejection: "Mistral didn't accept this key. Create a new one.",
  },
  [CredentialType.DEEPSEEK]: {
    service: "DeepSeek",
    url: () => "https://api.deepseek.com/models",
    headers: bearer,
    isRejected: hasStatus(401, 403),
    rejection: "DeepSeek didn't accept this key. Create a new one.",
  },
  [CredentialType.XAI]: {
    service: "xAI",
    url: () => "https://api.x.ai/v1/models",
    headers: bearer,
    isRejected: hasStatus(401, 403),
    rejection: "xAI didn't accept this key. Create a new one.",
  },
  [CredentialType.NOTION]: {
    service: "Notion",
    url: () => "https://api.notion.com/v1/users/me",
    headers: (value) => ({ ...bearer(value), "Notion-Version": "2022-06-28" }),
    isRejected: hasStatus(401, 403),
    rejection: "Notion didn't accept this token. Create a new one.",
  },
  [CredentialType.GITHUB]: {
    service: "GitHub",
    url: () => "https://api.github.com/user",
    headers: (value) => ({ ...bearer(value), "User-Agent": "M9M" }),
    isRejected: hasStatus(401, 403),
    rejection: "GitHub didn't accept this token. Create a new one.",
  },
  [CredentialType.AIRTABLE]: {
    service: "Airtable",
    url: () => "https://api.airtable.com/v0/meta/whoami",
    headers: bearer,
    isRejected: hasStatus(401, 403),
    rejection: "Airtable didn't accept this token. Create a new one.",
  },
  [CredentialType.DISCORD]: {
    service: "Discord",
    url: (value) => value,
    isRejected: hasStatus(401, 403, 404),
    rejection:
      "This webhook no longer exists in Discord. Create a new one there.",
  },
};

const readBody = async (response: Response) => {
  const { bytes } = await readLimitedBytes(response.body, MAX_RESPONSE_BYTES);
  try {
    return asRecord(JSON.parse(bytes.toString("utf8")));
  } catch {
    return {};
  }
};

const interpret = (probe: Probe, reply: Reply): ConnectionCheck => {
  if (reply.status >= 200 && reply.status < 300) {
    return { status: "valid", message: `Works. ${probe.service} accepted it.` };
  }
  const limited = probe.describeLimited?.(reply);
  if (limited) return { status: "valid", message: limited };
  if (probe.isRejected(reply)) {
    return { status: "rejected", message: probe.rejection };
  }
  if (reply.status === 429) {
    return {
      status: "unknown",
      message: `${probe.service} is busy. Test again in a minute.`,
    };
  }
  return {
    status: "unknown",
    message: `${probe.service} couldn't check this right now. Try again later.`,
  };
};

export const checkConnection = async (
  type: SupportedCredentialType,
  value: string,
): Promise<ConnectionCheck> => {
  const problem = getCredentialValueProblem(type, value);
  if (problem || !/^[\x21-\x7e]+$/.test(value)) {
    return {
      status: "rejected",
      message: "The saved value has a typo. Edit it and paste it again.",
    };
  }
  if (type === CredentialType.SLACK) {
    return {
      status: "unknown",
      message:
        "Slack can't check a link without posting a message. Test it from a Slack step.",
    };
  }

  const probe = PROBES[type];
  try {
    const response = await fetch(probe.url(value), {
      headers: { Accept: "application/json", ...probe.headers?.(value) },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return interpret(probe, {
      status: response.status,
      body: await readBody(response),
    });
  } catch {
    return {
      status: "unknown",
      message: `Couldn't reach ${probe.service}. Try again in a moment.`,
    };
  }
};

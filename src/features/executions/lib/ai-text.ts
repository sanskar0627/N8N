import { APICallError, generateText, type LanguageModel, RetryError } from "ai";
import { NonRetriableError } from "inngest";
import { getGeneratedText } from "@/features/executions/lib/generated-text";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import type { NodeExecutor } from "@/features/executions/types";

export type AiNodeExecutorData = {
  variableName?: string;
  apiKey?: string;
  model?: string;
  systemPrompt?: string;
  userPrompt?: string;
};

type AiProvider = {
  label: string;
  stepName: string;
  outputField: string;
  defaultModel: string;
  createModel: (apiKey: string, model: string) => LanguageModel;
};

const withDetail = (summary: string, detail: string) =>
  detail ? `${summary} (${detail})` : summary;

export const describeAiError = (
  error: unknown,
  { model, apiKey }: { model: string; apiKey: string },
): string => {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (!APICallError.isInstance(cause)) {
    return cause instanceof Error && cause.message
      ? redactSecretsInText(cause.message.replaceAll(apiKey, "[redacted]"))
      : "The request failed";
  }

  const detail = redactSecretsInText(
    cause.message.replaceAll(apiKey, "[redacted]"),
  )
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.$/, "")
    .slice(0, 300);
  const status = cause.statusCode;

  if (status === 401 || status === 403 || /api[ _-]?key/i.test(detail)) {
    return withDetail(
      "The provider rejected the API key. Check the credential used by this node",
      detail,
    );
  }
  if (status === 402) {
    return withDetail("The provider account is out of credit", detail);
  }
  if (status === 404) {
    return withDetail(`Model "${model}" is not available`, detail);
  }
  if (status === 429) {
    return withDetail(
      "The provider's rate limit or quota was reached. Try again later",
      detail,
    );
  }
  if (status !== undefined && status >= 500) {
    return withDetail(
      `The provider is having problems (status ${status}). Try again later`,
      detail,
    );
  }
  return detail || "The request failed";
};

export const createAiExecutor =
  ({
    label,
    stepName,
    outputField,
    defaultModel,
    createModel,
  }: AiProvider): NodeExecutor<AiNodeExecutorData> =>
  async ({ data, nodeId, context, step, signal }) => {
    const { variableName, apiKey } = data;
    if (!variableName) {
      throw new NonRetriableError(`${label}: Variable name is required`);
    }
    if (!apiKey) {
      throw new NonRetriableError(`${label}: API key is required`);
    }
    if (!data.userPrompt) {
      throw new NonRetriableError(`${label}: User prompt is required`);
    }

    const model = data.model || defaultModel;
    const system = data.systemPrompt
      ? resolveTemplate(data.systemPrompt, context, "system prompt")
      : "You are a helpful assistant.";
    const prompt = resolveTemplate(data.userPrompt, context, "user prompt");
    if (!prompt.trim()) {
      throw new NonRetriableError(
        `${label}: The user prompt is empty.${describeMissingVariables(data.userPrompt, context)}`,
      );
    }

    const text = await step.run(nodeStepId(stepName, nodeId), async () => {
      let result: Awaited<ReturnType<typeof generateText>>;
      try {
        result = await generateText({
          model: createModel(apiKey, model),
          system,
          prompt,
          abortSignal: signal,
        });
      } catch (error) {
        throw new NonRetriableError(
          `${label}: ${describeAiError(error, { model, apiKey })}`,
          { cause: error },
        );
      }

      const generated = getGeneratedText(result);
      if (!generated.trim()) {
        throw new NonRetriableError(
          `${label}: The model returned no text (finish reason: ${result.finishReason})`,
        );
      }
      return generated;
    });

    return { ...context, [variableName]: { [outputField]: text } };
  };

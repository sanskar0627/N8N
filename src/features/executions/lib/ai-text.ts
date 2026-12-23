import { generateText } from "ai";
import { NonRetriableError } from "inngest";
import { parseJsonAnswer } from "@/features/ai/lib/json-answer";
import { AI_PROVIDERS } from "@/features/ai/providers";
import { createAiModel } from "@/features/ai/server/create-model";
import { describeAiError } from "@/features/ai/server/describe-error";
import {
  type AiNodeType,
  getAiNodeConfig,
  getDefaultModel,
  JSON_OUTPUT_FIELD,
  resolveAiProvider,
} from "@/features/executions/components/ai-node/config";
import { getGeneratedText } from "@/features/executions/lib/generated-text";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import type { NodeExecutor } from "@/features/executions/types";

export type AiNodeExecutorData = {
  variableName?: string;
  provider?: string;
  apiKey?: string;
  model?: string;
  systemPrompt?: string;
  userPrompt?: string;
  temperature?: number;
  maxOutputTokens?: number;
  answerAsJson?: boolean;
};

type Generated = Awaited<ReturnType<typeof generateText>>;

const JSON_INSTRUCTION =
  "Reply with one valid JSON object or array and nothing else. No explanation and no code fences.";

const numberOrNothing = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const describeEmptyAnswer = (
  finishReason: Generated["finishReason"],
  provider: string,
) => {
  const reason = `finish reason: ${finishReason}`;
  if (finishReason === "content-filter") {
    return `${provider} blocked the answer because of its content rules. Change the prompt and try again (${reason})`;
  }
  if (finishReason === "length") {
    return `The answer was cut off before it began. Raise Longest answer under More options (${reason})`;
  }
  return `The model returned no text (${reason})`;
};

const describeBadJson = (
  text: string,
  finishReason: Generated["finishReason"],
) =>
  finishReason === "length"
    ? "The JSON answer was cut off. Raise Longest answer under More options"
    : `The answer is not valid JSON. Say in the prompt which fields you want, or turn off Answer as JSON. It started with: ${text.trim().replace(/\s+/g, " ").slice(0, 120).toWellFormed()}`;

export const createAiExecutor = (
  type: AiNodeType,
): NodeExecutor<AiNodeExecutorData> => {
  const { name, outputField } = getAiNodeConfig(type);
  const label = `${name} step`;
  const fail = (message: string, cause?: unknown) =>
    new NonRetriableError(`${label}: ${message}`, { cause });

  return async ({ data, nodeId, context, step, signal }) => {
    const { variableName, apiKey } = data;
    const provider = resolveAiProvider(type, data);
    if (!variableName) throw fail("Add a variable name");
    if (!provider) throw fail("Choose what to connect through");
    if (!apiKey) throw fail("Add a credential");
    if (!data.userPrompt) throw fail("Add a prompt");

    const { name: providerName, maxTemperature } = AI_PROVIDERS[provider];
    const model = data.model || getDefaultModel(type, provider);
    const answerAsJson = data.answerAsJson === true;
    const instructions = data.systemPrompt
      ? resolveTemplate(data.systemPrompt, context, "system prompt")
      : "You are a helpful assistant.";
    const prompt = resolveTemplate(data.userPrompt, context, "user prompt");
    if (!prompt.trim()) {
      throw fail(
        `The prompt is empty.${describeMissingVariables(data.userPrompt, context)}`,
      );
    }
    const temperature = numberOrNothing(data.temperature);

    const text = await step.run(
      nodeStepId(`${type.toLowerCase()}-generate-text`, nodeId),
      async () => {
        let result: Generated;
        try {
          result = await generateText({
            model: createAiModel({ provider, apiKey, model, answerAsJson }),
            system: answerAsJson
              ? `${instructions}\n\n${JSON_INSTRUCTION}`
              : instructions,
            prompt,
            temperature:
              temperature === undefined
                ? undefined
                : Math.min(temperature, maxTemperature),
            maxOutputTokens: numberOrNothing(data.maxOutputTokens),
            abortSignal: signal,
          });
        } catch (error) {
          throw fail(
            describeAiError(error, { model, apiKey, provider: providerName }),
            error,
          );
        }

        const generated = getGeneratedText(result);
        if (!generated.trim()) {
          throw fail(describeEmptyAnswer(result.finishReason, providerName));
        }
        if (answerAsJson && !parseJsonAnswer(generated)) {
          throw fail(describeBadJson(generated, result.finishReason));
        }
        return generated;
      },
    );

    return {
      ...context,
      [variableName]: {
        [outputField]: text,
        ...(answerAsJson ? { [JSON_OUTPUT_FIELD]: parseJsonAnswer(text) } : {}),
      },
    };
  };
};

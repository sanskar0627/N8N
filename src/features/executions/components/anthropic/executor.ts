import { createAnthropic } from "@ai-sdk/anthropic";
import { AI_NODE_CONFIG } from "@/features/executions/components/ai-node/config";
import { createAiExecutor } from "@/features/executions/lib/ai-text";

export const anthropicExecutor = createAiExecutor({
  label: "Anthropic Node",
  stepName: "anthropic-generate-text",
  outputField: AI_NODE_CONFIG.ANTHROPIC.outputField,
  defaultModel: AI_NODE_CONFIG.ANTHROPIC.defaultModel,
  createModel: (apiKey, model) => createAnthropic({ apiKey })(model),
});

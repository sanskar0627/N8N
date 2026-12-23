import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { AI_NODE_CONFIG } from "@/features/executions/components/ai-node/config";
import { createAiExecutor } from "@/features/executions/lib/ai-text";

export const openaiExecutor = createAiExecutor({
  label: "OpenAI step",
  stepName: "openai-generate-text",
  outputField: AI_NODE_CONFIG.OPENAI.outputField,
  defaultModel: AI_NODE_CONFIG.OPENAI.defaultModel,
  createModel: (apiKey, model) => createOpenRouter({ apiKey })(model),
});

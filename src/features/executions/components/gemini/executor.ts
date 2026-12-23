import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { AI_NODE_CONFIG } from "@/features/executions/components/ai-node/config";
import { createAiExecutor } from "@/features/executions/lib/ai-text";

export const geminiExecutor = createAiExecutor({
  label: "Gemini Node",
  stepName: "gemini-generate-text",
  outputField: AI_NODE_CONFIG.GEMINI.outputField,
  defaultModel: AI_NODE_CONFIG.GEMINI.defaultModel,
  createModel: (apiKey, model) => createGoogleGenerativeAI({ apiKey })(model),
});

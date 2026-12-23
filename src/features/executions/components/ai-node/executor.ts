import { createAiExecutor } from "@/features/executions/lib/ai-text";
import type { NodeExecutor } from "@/features/executions/types";
import { AI_NODE_TYPES, type AiNodeType } from "./config";

export const aiExecutors = Object.fromEntries(
  AI_NODE_TYPES.map((type) => [type, createAiExecutor(type)]),
) as Record<AiNodeType, NodeExecutor>;

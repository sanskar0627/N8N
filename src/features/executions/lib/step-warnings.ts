import { findConditionWarnings } from "@/features/executions/components/condition/evaluate";
import { findTemplateWarnings } from "@/features/executions/lib/template-warnings";
import type { WorkflowContext } from "@/features/executions/types";
import { NodeType } from "@/generated/prisma/enums";

export const findStepWarnings = (
  node: { type: string; data?: unknown },
  context: WorkflowContext,
  skippedNames: readonly string[] = [],
) =>
  node.type === NodeType.CONDITION
    ? findConditionWarnings(node, context, skippedNames)
    : findTemplateWarnings(node, context, skippedNames);

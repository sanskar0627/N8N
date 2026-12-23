import type { NodeTypes } from "@xyflow/react";
import { InitialNode } from "@/components/initial-node";
import { WorkflowNode } from "@/components/workflow-node";
import { NodeType } from "@/generated/prisma/enums";

export const nodeComponents = {
  [NodeType.INITIAL]: InitialNode,
  [NodeType.MANUAL_TRIGGER]: WorkflowNode,
  [NodeType.GOOGLE_FORM_TRIGGER]: WorkflowNode,
  [NodeType.STRIPE_TRIGGER]: WorkflowNode,
  [NodeType.HTTP_REQUEST]: WorkflowNode,
  [NodeType.OPENAI]: WorkflowNode,
  [NodeType.ANTHROPIC]: WorkflowNode,
  [NodeType.GEMINI]: WorkflowNode,
  [NodeType.DISCORD]: WorkflowNode,
  [NodeType.SLACK]: WorkflowNode,
  [NodeType.WEBHOOK_TRIGGER]: WorkflowNode,
  [NodeType.SCHEDULE_TRIGGER]: WorkflowNode,
  [NodeType.GITHUB_TRIGGER]: WorkflowNode,
  [NodeType.CONDITION]: WorkflowNode,
  [NodeType.TELEGRAM]: WorkflowNode,
  [NodeType.EMAIL]: WorkflowNode,
} as const satisfies NodeTypes;

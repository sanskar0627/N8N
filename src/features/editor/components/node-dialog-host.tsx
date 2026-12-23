"use client";

import { type ComponentType, useState } from "react";
import { useEditor } from "@/features/editor/context";
import {
  getDefaultVariableName,
  getTakenVariableNames,
} from "@/features/editor/hooks/use-workflow-canvas";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { getUpstreamVariables } from "@/features/editor/lib/variables";
import { AiNodeDialog } from "@/features/executions/components/ai-node/dialog";
import { ConditionDialog } from "@/features/executions/components/condition/dialog";
import { EmailDialog } from "@/features/executions/components/email/dialog";
import { HttpRequestDialog } from "@/features/executions/components/http-request/dialog";
import { TelegramDialog } from "@/features/executions/components/telegram/dialog";
import { TestNodeDialog } from "@/features/executions/components/test-node-dialog";
import { WebhookMessageDialog } from "@/features/executions/components/webhook-message/dialog";
import { GithubTriggerDialog } from "@/features/triggers/components/github-trigger/dialog";
import { GoogleFormTriggerDialog } from "@/features/triggers/components/google-form-trigger/dialog";
import { ScheduleTriggerDialog } from "@/features/triggers/components/schedule-trigger/dialog";
import { StripeTriggerDialog } from "@/features/triggers/components/stripe-trigger/dialog";
import { WebhookTriggerDialog } from "@/features/triggers/components/webhook-trigger/dialog";
import { NodeType } from "@/generated/prisma/enums";

const SETTINGS_DIALOGS: Partial<
  Record<string, ComponentType<StepDialogProps>>
> = {
  [NodeType.GOOGLE_FORM_TRIGGER]: GoogleFormTriggerDialog,
  [NodeType.STRIPE_TRIGGER]: StripeTriggerDialog,
  [NodeType.WEBHOOK_TRIGGER]: WebhookTriggerDialog,
  [NodeType.SCHEDULE_TRIGGER]: ScheduleTriggerDialog,
  [NodeType.GITHUB_TRIGGER]: GithubTriggerDialog,
  [NodeType.HTTP_REQUEST]: HttpRequestDialog,
  [NodeType.OPENAI]: AiNodeDialog,
  [NodeType.ANTHROPIC]: AiNodeDialog,
  [NodeType.GEMINI]: AiNodeDialog,
  [NodeType.DISCORD]: WebhookMessageDialog,
  [NodeType.SLACK]: WebhookMessageDialog,
  [NodeType.CONDITION]: ConditionDialog,
  [NodeType.TELEGRAM]: TelegramDialog,
  [NodeType.EMAIL]: EmailDialog,
};

interface NodeDialogHostProps {
  nodeId: string;
  kind: "settings" | "test";
  onClose: () => void;
}

export const NodeDialogHost = ({
  nodeId,
  kind,
  onClose,
}: NodeDialogHostProps) => {
  const { getCanvas } = useEditor();
  const [props] = useState(() => {
    const { nodes, edges } = getCanvas();
    const node = nodes.find((candidate) => candidate.id === nodeId);
    if (!node) return null;
    return {
      node,
      groups: getUpstreamVariables(nodeId, nodes, edges),
      takenNames: getTakenVariableNames(nodes, nodeId),
      defaultVariableName: getDefaultVariableName(node, nodes),
    };
  });

  const Dialog =
    kind === "test" ? TestNodeDialog : SETTINGS_DIALOGS[props?.node.type ?? ""];
  if (!props || !Dialog) return null;

  return <Dialog {...props} onClose={onClose} />;
};

"use client";

import { type ComponentType, useState } from "react";
import { useEditor } from "@/features/editor/context";
import {
  getDefaultVariableName,
  getTakenVariableNames,
} from "@/features/editor/hooks/use-workflow-canvas";
import {
  getNodeLabel,
  isTriggerType,
} from "@/features/editor/lib/node-catalog";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { getStepName } from "@/features/editor/lib/step-name";
import { getUpstreamVariables } from "@/features/editor/lib/variables";
import { AiNodeDialog } from "@/features/executions/components/ai-node/dialog";
import { AirtableDialog } from "@/features/executions/components/airtable/dialog";
import { ConditionDialog } from "@/features/executions/components/condition/dialog";
import { EmailDialog } from "@/features/executions/components/email/dialog";
import { GithubIssueDialog } from "@/features/executions/components/github-issue/dialog";
import { HttpRequestDialog } from "@/features/executions/components/http-request/dialog";
import { NotionDialog } from "@/features/executions/components/notion/dialog";
import { SetDataDialog } from "@/features/executions/components/set-data/dialog";
import { TelegramDialog } from "@/features/executions/components/telegram/dialog";
import { TestNodeDialog } from "@/features/executions/components/test-node-dialog";
import { WaitDialog } from "@/features/executions/components/wait/dialog";
import { WebhookMessageDialog } from "@/features/executions/components/webhook-message/dialog";
import { GithubTriggerDialog } from "@/features/triggers/components/github-trigger/dialog";
import { GitlabTriggerDialog } from "@/features/triggers/components/gitlab-trigger/dialog";
import { GoogleFormTriggerDialog } from "@/features/triggers/components/google-form-trigger/dialog";
import { RssTriggerDialog } from "@/features/triggers/components/rss-trigger/dialog";
import { ScheduleTriggerDialog } from "@/features/triggers/components/schedule-trigger/dialog";
import { ShopifyTriggerDialog } from "@/features/triggers/components/shopify-trigger/dialog";
import { StripeTriggerDialog } from "@/features/triggers/components/stripe-trigger/dialog";
import { TelegramTriggerDialog } from "@/features/triggers/components/telegram-trigger/dialog";
import { TypeformTriggerDialog } from "@/features/triggers/components/typeform-trigger/dialog";
import { WebhookTriggerDialog } from "@/features/triggers/components/webhook-trigger/dialog";
import { WorkflowFailedTriggerDialog } from "@/features/triggers/components/workflow-failed-trigger/dialog";
import { NodeType } from "@/generated/prisma/enums";
import { StepNameProvider } from "./step-name-field";

const SETTINGS_DIALOGS: Partial<
  Record<string, ComponentType<StepDialogProps>>
> = {
  [NodeType.GOOGLE_FORM_TRIGGER]: GoogleFormTriggerDialog,
  [NodeType.STRIPE_TRIGGER]: StripeTriggerDialog,
  [NodeType.WEBHOOK_TRIGGER]: WebhookTriggerDialog,
  [NodeType.SCHEDULE_TRIGGER]: ScheduleTriggerDialog,
  [NodeType.GITHUB_TRIGGER]: GithubTriggerDialog,
  [NodeType.TELEGRAM_TRIGGER]: TelegramTriggerDialog,
  [NodeType.RSS_TRIGGER]: RssTriggerDialog,
  [NodeType.GITLAB_TRIGGER]: GitlabTriggerDialog,
  [NodeType.SHOPIFY_TRIGGER]: ShopifyTriggerDialog,
  [NodeType.TYPEFORM_TRIGGER]: TypeformTriggerDialog,
  [NodeType.WORKFLOW_FAILED_TRIGGER]: WorkflowFailedTriggerDialog,
  [NodeType.HTTP_REQUEST]: HttpRequestDialog,
  [NodeType.OPENAI]: AiNodeDialog,
  [NodeType.ANTHROPIC]: AiNodeDialog,
  [NodeType.GEMINI]: AiNodeDialog,
  [NodeType.OPENROUTER]: AiNodeDialog,
  [NodeType.GROQ]: AiNodeDialog,
  [NodeType.MISTRAL]: AiNodeDialog,
  [NodeType.DEEPSEEK]: AiNodeDialog,
  [NodeType.XAI]: AiNodeDialog,
  [NodeType.DISCORD]: WebhookMessageDialog,
  [NodeType.SLACK]: WebhookMessageDialog,
  [NodeType.CONDITION]: ConditionDialog,
  [NodeType.TELEGRAM]: TelegramDialog,
  [NodeType.EMAIL]: EmailDialog,
  [NodeType.SET_DATA]: SetDataDialog,
  [NodeType.WAIT]: WaitDialog,
  [NodeType.GITHUB_ISSUE]: GithubIssueDialog,
  [NodeType.NOTION]: NotionDialog,
  [NodeType.AIRTABLE]: AirtableDialog,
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
  const { getCanvas, renameStep } = useEditor();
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

  if (kind === "test") return <Dialog {...props} onClose={onClose} />;

  const savesNameOnClose = isTriggerType(props.node.type);
  return (
    <StepNameProvider
      initialValue={getStepName(props.node)}
      placeholder={getNodeLabel(props.node.type)}
    >
      {(getName) => (
        <Dialog
          {...props}
          onClose={() => {
            if (savesNameOnClose) renameStep(nodeId, getName());
            onClose();
          }}
        />
      )}
    </StepNameProvider>
  );
};

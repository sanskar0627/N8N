import { z } from "zod";
import { asRecord } from "@/features/executions/lib/record";
import { NodeType } from "@/generated/prisma/enums";

const VARIABLE_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export const variableNameSchema = z
  .string()
  .min(1, "Variable name is required")
  .regex(VARIABLE_NAME_PATTERN, {
    message:
      "Variable name must start with a letter or underscore and can only contain letters, numbers, and underscores",
  });

type NodeWithData = {
  type?: string | null;
  data?: Record<string, unknown>;
};

const TRIGGER_VARIABLE_NAMES: Record<string, string> = {
  [NodeType.GOOGLE_FORM_TRIGGER]: "googleForm",
  [NodeType.STRIPE_TRIGGER]: "stripe",
  [NodeType.WEBHOOK_TRIGGER]: "webhook",
  [NodeType.SCHEDULE_TRIGGER]: "schedule",
  [NodeType.GITHUB_TRIGGER]: "github",
  [NodeType.TELEGRAM_TRIGGER]: "telegram",
  [NodeType.RSS_TRIGGER]: "rss",
  [NodeType.GITLAB_TRIGGER]: "gitlab",
  [NodeType.SHOPIFY_TRIGGER]: "shopify",
  [NodeType.TYPEFORM_TRIGGER]: "typeform",
  [NodeType.WORKFLOW_FAILED_TRIGGER]: "failure",
};

export const getTriggerVariableName = (type: string | null | undefined) =>
  TRIGGER_VARIABLE_NAMES[type ?? ""];

export const getStepVariable = (node: { data?: unknown }): string | null => {
  const { variableName } = asRecord(node.data);
  return typeof variableName === "string" && variableName ? variableName : null;
};

export const findDuplicateVariableNames = (nodes: NodeWithData[]) => {
  const seen = new Set<string>(
    nodes.flatMap((node) => getTriggerVariableName(node.type) ?? []),
  );
  const duplicates = new Set<string>();

  for (const node of nodes) {
    const variableName = node.data?.variableName;

    if (typeof variableName !== "string" || variableName.length === 0) {
      continue;
    }

    if (seen.has(variableName)) {
      duplicates.add(variableName);
    } else {
      seen.add(variableName);
    }
  }

  return [...duplicates];
};

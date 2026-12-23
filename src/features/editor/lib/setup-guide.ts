import type { Edge, Node } from "@xyflow/react";
import { readSchedule } from "@/features/triggers/components/schedule-trigger/schema";
import { hasStoredSecret } from "@/features/workflows/lib/stored-secret";
import { NodeType } from "@/generated/prisma/enums";
import { getSetupProblem, isTriggerType } from "./node-catalog";
import { getStepLabel } from "./step-name";

export type SetupTask = {
  nodeId: string;
  type: string;
  label: string;
  action: string;
};

type TriggerSetup = {
  action: string;
  isDone: (data: Record<string, unknown>) => boolean;
};

const isConnected = (data: Record<string, unknown>) =>
  typeof data.connectedAt === "string";

const TRIGGER_SETUP: Partial<Record<string, TriggerSetup>> = {
  [NodeType.GOOGLE_FORM_TRIGGER]: {
    action: "Connect your form",
    isDone: hasStoredSecret,
  },
  [NodeType.STRIPE_TRIGGER]: {
    action: "Connect your Stripe account",
    isDone: hasStoredSecret,
  },
  [NodeType.SCHEDULE_TRIGGER]: {
    action: "Choose when it runs",
    isDone: (data) => readSchedule(data.schedule) !== null,
  },
  [NodeType.WEBHOOK_TRIGGER]: {
    action: "Get your link",
    isDone: hasStoredSecret,
  },
  [NodeType.GITHUB_TRIGGER]: {
    action: "Connect your GitHub repo",
    isDone: isConnected,
  },
  [NodeType.GITLAB_TRIGGER]: {
    action: "Connect your GitLab project",
    isDone: isConnected,
  },
  [NodeType.SHOPIFY_TRIGGER]: {
    action: "Connect your shop",
    isDone: isConnected,
  },
  [NodeType.TYPEFORM_TRIGGER]: {
    action: "Connect your Typeform",
    isDone: isConnected,
  },
  [NodeType.TELEGRAM_TRIGGER]: {
    action: "Connect your bot",
    isDone: isConnected,
  },
  [NodeType.RSS_TRIGGER]: {
    action: "Choose a feed",
    isDone: (data) =>
      typeof data.feedUrl === "string" && readSchedule(data.schedule) !== null,
  },
};

export const getTriggerSetup = (
  type: string | undefined,
  data: Record<string, unknown>,
): string | null => {
  const setup = TRIGGER_SETUP[type ?? ""];
  return setup && !setup.isDone(data) ? setup.action : null;
};

export const getSetupTasks = (
  nodes: readonly Pick<Node, "id" | "type" | "data" | "position">[],
): SetupTask[] =>
  [...nodes]
    .sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y)
    .flatMap(({ id, type, data }) => {
      const action = isTriggerType(type)
        ? getTriggerSetup(type, data)
        : getSetupProblem(type, data);
      return action
        ? [
            {
              nodeId: id,
              type: type ?? "",
              label: getStepLabel({ type, data }),
              action,
            },
          ]
        : [];
    });

export const canRunNow = (
  nodes: readonly Pick<Node, "id" | "type">[],
  edges: readonly Pick<Edge, "source">[],
) =>
  nodes.some(
    ({ id, type }) =>
      type === NodeType.MANUAL_TRIGGER &&
      edges.some((edge) => edge.source === id),
  );

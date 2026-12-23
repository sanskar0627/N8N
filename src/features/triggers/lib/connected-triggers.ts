import { NodeType } from "@/generated/prisma/enums";

const CONNECTED_BY_EVENTS: string[] = [
  NodeType.GITHUB_TRIGGER,
  NodeType.GITLAB_TRIGGER,
  NodeType.SHOPIFY_TRIGGER,
  NodeType.TYPEFORM_TRIGGER,
];

export const isConnectedByEvents = (type: string | undefined | null) =>
  CONNECTED_BY_EVENTS.includes(type ?? "");

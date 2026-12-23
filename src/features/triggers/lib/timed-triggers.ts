import { NodeType } from "@/generated/prisma/enums";

export const TIMED_TRIGGER_TYPES: NodeType[] = [
  NodeType.SCHEDULE_TRIGGER,
  NodeType.RSS_TRIGGER,
];

export const isTimedTrigger = (type: string | undefined | null) =>
  TIMED_TRIGGER_TYPES.some((timed) => timed === type);

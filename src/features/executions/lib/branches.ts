import { NodeType } from "@/generated/prisma/enums";

export const BRANCHES = ["yes", "no"] as const;

export type Branch = (typeof BRANCHES)[number];

export const BRANCH_LABELS: Record<Branch, string> = { yes: "Yes", no: "No" };

export const isBranch = (value: unknown): value is Branch =>
  BRANCHES.some((branch) => branch === value);

export const hasBranches = (type: string | null | undefined) =>
  type === NodeType.CONDITION;

export const getBranch = (
  type: string | null | undefined,
  output: string | null | undefined,
): Branch | null => {
  if (!hasBranches(type)) return null;
  return isBranch(output) ? output : "yes";
};

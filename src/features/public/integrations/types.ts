import type { SupportedCredentialType } from "@/features/credentials/config";
import type { NodeType } from "@/generated/prisma/enums";

export type IntegrationKind = "apps" | "ai" | "builtin";

export type IntegrationContent = {
  slug: string;
  kind: IntegrationKind;
  name: string;
  keyOwner?: string;
  title: string;
  description: string;
  answer: string;
  types: NodeType[];
  credential?: SupportedCredentialType;
  ideas: string[];
  goodToKnow: string[];
  limits: string[];
  related: string[];
};

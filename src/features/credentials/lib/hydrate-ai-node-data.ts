import { NonRetriableError } from "inngest";
import { canUseStoredKey } from "@/features/executions/components/ai-node/config";
import type { CredentialType, NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import {
  getCredentialTypeForNode,
  isCredentialNodeType,
  isServiceNodeType,
  SERVICE_NODE_SECRET_FIELDS,
  TRIGGER_NODE_CREDENTIAL_TYPES,
  WEBHOOK_NODE_CREDENTIAL_TYPES,
} from "../config";
import { readCredentialValue } from "./credential-value";
import { readNodeSecret } from "./node-secret";
import { isAllowedWebhookUrl, isWebhookCredentialType } from "./webhook-url";

type CredentialLookup = (input: {
  id: string;
  userId: string;
  type: CredentialType;
}) => Promise<{ value: string } | null>;

const findCredential: CredentialLookup = ({ id, userId, type }) =>
  prisma.credential.findFirst({
    where: { id, userId, type },
    select: { value: true },
  });

const secretFieldForNode = (nodeType: NodeType) => {
  if (nodeType in WEBHOOK_NODE_CREDENTIAL_TYPES) {
    return "webhookUrl";
  }

  return isServiceNodeType(nodeType)
    ? SERVICE_NODE_SECRET_FIELDS[nodeType]
    : "apiKey";
};

export const hydrateNodeData = async (
  {
    nodeType,
    data,
    userId,
  }: {
    nodeType: NodeType;
    data: Record<string, unknown>;
    userId: string;
  },
  lookup: CredentialLookup = findCredential,
) => {
  if (
    !isCredentialNodeType(nodeType) ||
    nodeType in TRIGGER_NODE_CREDENTIAL_TYPES
  ) {
    return data;
  }

  const secretField = secretFieldForNode(nodeType);
  const existingSecret = data[secretField];
  if (
    typeof existingSecret === "string" &&
    existingSecret.length > 0 &&
    canUseStoredKey(nodeType, data)
  ) {
    return {
      ...data,
      [secretField]: readNodeSecret(existingSecret),
    };
  }

  if (typeof data.credentialId !== "string" || data.credentialId.length === 0) {
    const { [secretField]: _unusable, ...rest } = data;
    return rest;
  }

  const credentialType = getCredentialTypeForNode(nodeType, data);
  const credential = await lookup({
    id: data.credentialId,
    userId,
    type: credentialType,
  });

  if (!credential) {
    throw new NonRetriableError(
      "The credential for this step was deleted. Open the step and pick another one.",
    );
  }

  const value = readCredentialValue(credential.value);
  if (
    isWebhookCredentialType(credentialType) &&
    !isAllowedWebhookUrl(value, credentialType)
  ) {
    throw new NonRetriableError(
      "The webhook URL in this credential is not valid. Update the credential.",
    );
  }

  return {
    ...data,
    [secretField]: value,
  };
};

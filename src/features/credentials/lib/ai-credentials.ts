import type { CredentialType } from "@/generated/prisma/enums";
import {
  type CredentialNodeType,
  getCredentialTypeForNode,
  isCredentialNodeType,
} from "../config";

export type NodeCredentialRef = {
  nodeType: CredentialNodeType;
  credentialId: string;
  provider?: string;
};

type NodeLike = {
  type?: string | null;
  data?: Record<string, unknown>;
};

export const collectNodeCredentialRefs = (
  nodes: NodeLike[],
): NodeCredentialRef[] => {
  const refs: NodeCredentialRef[] = [];

  for (const node of nodes) {
    if (!node.type || !isCredentialNodeType(node.type)) {
      continue;
    }

    const credentialId = node.data?.credentialId;
    if (typeof credentialId !== "string" || credentialId.length === 0) {
      continue;
    }

    const provider = node.data?.provider;
    refs.push({
      nodeType: node.type,
      credentialId,
      ...(typeof provider === "string" ? { provider } : {}),
    });
  }

  return refs;
};

export const findInvalidNodeCredentialRef = (
  refs: NodeCredentialRef[],
  credentials: Array<{ id: string; type: CredentialType }>,
) => {
  const byId = new Map(
    credentials.map((credential) => [credential.id, credential]),
  );

  for (const ref of refs) {
    const credential = byId.get(ref.credentialId);
    if (!credential) {
      return "The credential used by a step was deleted. Pick another one.";
    }

    if (credential.type !== getCredentialTypeForNode(ref.nodeType, ref)) {
      return "This credential is for a different service. Pick another one.";
    }
  }

  return null;
};

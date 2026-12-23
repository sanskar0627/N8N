import type { CanvasSnapshot } from "./canvas-snapshot";

const drafts = new Map<string, CanvasSnapshot>();

export const readDraft = (workflowId: string) => drafts.get(workflowId);

export const storeDraft = (workflowId: string, canvas: CanvasSnapshot) => {
  drafts.set(workflowId, canvas);
};

export const clearDraft = (workflowId: string) => {
  drafts.delete(workflowId);
};

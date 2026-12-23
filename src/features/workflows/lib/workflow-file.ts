export const WORKFLOW_FILE_FORMAT = "m9m-workflow";
export const WORKFLOW_FILE_VERSION = 1;
export const WORKFLOW_FILE_EXTENSION = ".m9m.json";
export const MAX_WORKFLOW_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_WORKFLOW_FILES = 20;

export type WorkflowFile = {
  format: typeof WORKFLOW_FILE_FORMAT;
  version: typeof WORKFLOW_FILE_VERSION;
  name: string;
  steps: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
    data: Record<string, unknown>;
  }>;
  connections: Array<{ from: string; to: string; branch?: "yes" | "no" }>;
};

export const toWorkflowFileText = (file: WorkflowFile) =>
  `${JSON.stringify(file, null, 2)}\n`;

export const getWorkflowFileName = (name: string) => {
  const slug = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .slice(0, 60)
    .toWellFormed()
    .replace(/^-+|-+$/g, "");
  return `${slug || "workflow"}${WORKFLOW_FILE_EXTENSION}`;
};

export const getFileSizeProblem = (bytes: number): string | null => {
  if (bytes === 0) return "This file is empty.";
  return bytes > MAX_WORKFLOW_FILE_BYTES
    ? "This file is too large. The limit is 2 MB."
    : null;
};

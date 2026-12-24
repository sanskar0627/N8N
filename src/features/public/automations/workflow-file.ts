import {
  getWorkflowFileName,
  toWorkflowFileText,
} from "@/features/workflows/lib/workflow-file";
import { buildWorkflowFile } from "@/features/workflows/server/workflow-file";
import { type Automation, buildDrawing } from "./library";

export const buildAutomationFile = ({ slug, template }: Automation) => {
  const { nodes, edges } = buildDrawing(template);
  const file = buildWorkflowFile({
    name: template.name,
    nodes,
    connection: edges.map(({ source, target, sourceHandle }) => ({
      fromNodeId: source,
      toNodeId: target,
      fromOutput: sourceHandle,
    })),
  });
  return { name: getWorkflowFileName(slug), text: toWorkflowFileText(file) };
};

import type {
  PlanConnection,
  PlanNode,
} from "@/features/executions/lib/workflow-plan";
import prisma from "@/lib/db";

export type WorkflowGraph = {
  id: string;
  name: string;
  userId: string;
  nodes: PlanNode[];
  connections: PlanConnection[];
};

export const loadWorkflowGraph = async (
  workflowId: string,
  userId?: string,
): Promise<WorkflowGraph | null> => {
  const [workflow, nodes, connections] = await Promise.all([
    prisma.workflow.findFirst({
      where: { id: workflowId, userId },
      select: { id: true, name: true, userId: true },
    }),
    prisma.node.findMany({
      where: { workflowId },
      select: { id: true, type: true, data: true },
    }),
    prisma.connection.findMany({
      where: { workflowId },
      select: { fromNodeId: true, toNodeId: true, fromOutput: true },
    }),
  ]);
  return workflow && { ...workflow, nodes, connections };
};

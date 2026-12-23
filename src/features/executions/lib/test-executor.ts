import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { runNode } from "@/features/executions/lib/run-node";
import type { WorkflowContext } from "@/features/executions/types";
import { NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";

const TRIGGER_NODE_TYPES: NodeType[] = [
  NodeType.INITIAL,
  NodeType.MANUAL_TRIGGER,
  NodeType.GOOGLE_FORM_TRIGGER,
  NodeType.STRIPE_TRIGGER,
  NodeType.WEBHOOK_TRIGGER,
  NodeType.SCHEDULE_TRIGGER,
  NodeType.GITHUB_TRIGGER,
  NodeType.TELEGRAM_TRIGGER,
  NodeType.RSS_TRIGGER,
  NodeType.GITLAB_TRIGGER,
  NodeType.SHOPIFY_TRIGGER,
  NodeType.TYPEFORM_TRIGGER,
  NodeType.WORKFLOW_FAILED_TRIGGER,
];

interface TestNodeParams {
  workflowId: string;
  nodeId: string;
  userId: string;
  mockContext?: Record<string, unknown>;
  nodeType?: string;
  nodeData?: Record<string, unknown>;
}

interface TestNodeResult {
  success: boolean;
  output?: WorkflowContext;
  error?: string;
}

export async function executeNodeForTest(
  params: TestNodeParams,
): Promise<TestNodeResult> {
  const {
    workflowId,
    nodeId,
    userId,
    mockContext = {},
    nodeType,
    nodeData: providedNodeData,
  } = params;

  try {
    const node = await prisma.node.findFirst({
      where: { id: nodeId, workflowId },
      include: {
        workflow: { select: { userId: true } },
      },
    });

    let resolvedType: NodeType;
    let resolvedData: Record<string, unknown>;

    if (node) {
      if (node.workflow.userId !== userId) {
        return { success: false, error: "Unauthorized" };
      }
      resolvedType = node.type;
      resolvedData =
        node.data && typeof node.data === "object" && !Array.isArray(node.data)
          ? (node.data as Record<string, unknown>)
          : {};
    } else if (nodeType && providedNodeData) {
      const workflow = await prisma.workflow.findFirst({
        where: { id: workflowId, userId },
      });
      if (!workflow) {
        return { success: false, error: "Unauthorized" };
      }
      resolvedType = nodeType as NodeType;
      resolvedData = providedNodeData;
    } else {
      return {
        success: false,
        error: "Step not found. Save the workflow, then try again.",
      };
    }

    if (TRIGGER_NODE_TYPES.includes(resolvedType as NodeType)) {
      return {
        success: false,
        error:
          "Triggers can't be tested on their own. Run the workflow instead.",
      };
    }

    const result = await runNode({
      node: { id: nodeId, type: resolvedType, data: resolvedData },
      workflowId,
      userId,
      context: mockContext,
    });

    return { success: true, output: result };
  } catch (error) {
    return {
      success: false,
      error: toUserErrorMessage(error),
    };
  }
}

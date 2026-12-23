CREATE INDEX "Workflow_userId_updatedAt_idx" ON "Workflow"("userId", "updatedAt" DESC);
CREATE INDEX "Node_workflowId_idx" ON "Node"("workflowId");
CREATE INDEX "Connection_workflowId_idx" ON "Connection"("workflowId");
CREATE INDEX "Connection_toNodeId_idx" ON "Connection"("toNodeId");

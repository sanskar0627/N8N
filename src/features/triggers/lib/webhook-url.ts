export const getWebhookUrl = (
  path: string,
  workflowId: string,
  nodeId: string,
) => {
  const url = new URL(path, window.location.origin);
  url.searchParams.set("workflowId", workflowId);
  url.searchParams.set("nodeId", nodeId);
  return url.toString();
};

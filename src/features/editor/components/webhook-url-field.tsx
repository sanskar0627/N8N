"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton } from "./copy-button";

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

export const WebhookUrlField = ({ url }: { url: string }) => {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Webhook URL</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={url}
          readOnly
          onFocus={(event) => event.target.select()}
          className="min-w-0 font-mono text-xs"
        />
        <CopyButton text={url} label="Copy" />
      </div>
    </div>
  );
};

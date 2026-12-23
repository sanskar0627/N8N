"use client";

import { DownloadIcon } from "lucide-react";
import { useDownloadAllWorkflows } from "@/features/workflows/hooks/use-workflow-files";
import { PendingButton } from "./pending-button";
import { SettingCard } from "./setting-card";

export const DownloadCard = ({ workflowCount }: { workflowCount: number }) => {
  const download = useDownloadAllWorkflows();

  return (
    <SettingCard
      title="Download my workflows"
      description={
        workflowCount === 0
          ? "You don't have any workflows yet."
          : "Get all your workflows in one file. To bring them back, choose Import from file on the Templates page. Keys and credentials are not in the file."
      }
      action={
        <PendingButton
          variant="outline"
          isPending={download.isPending}
          disabled={workflowCount === 0}
          onClick={() => download.mutate()}
        >
          {!download.isPending && <DownloadIcon aria-hidden />}
          Download
        </PendingButton>
      }
    />
  );
};

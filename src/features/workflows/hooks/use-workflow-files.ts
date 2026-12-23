import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "@/trpc/client";
import {
  getFileSizeProblem,
  getWorkflowFileName,
  MAX_WORKFLOW_FILES,
  toWorkflowFileText,
} from "../lib/workflow-file";

const saveFile = (name: string, text: string) => {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

export const useDownloadWorkflow = () => {
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  return useMutation({
    mutationFn: (id: string) =>
      queryClient.fetchQuery({
        ...trpc.workflows.exportFile.queryOptions({ id }),
        staleTime: 0,
        gcTime: 0,
        retry: false,
      }),
    onSuccess: (file) => {
      const fileName = getWorkflowFileName(file.name);
      saveFile(fileName, toWorkflowFileText(file));
      toast.success(`Downloaded ${fileName}`, {
        description:
          "Keys and credentials are not in the file. The text in your steps is.",
      });
    },
    onError: (error) => {
      toast.error("Couldn't download the workflow", {
        description: error.message,
      });
    },
  });
};

export type ImportProblem = { fileName: string; message: string };

export type ImportResult = {
  added: Array<{ id: string; name: string }>;
  problems: ImportProblem[];
  limitError?: unknown;
};

const isOverLimit = (error: unknown) =>
  (error as { data?: { code?: string } | null })?.data?.code === "FORBIDDEN";

export const useImportWorkflows = () => {
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const importFile = useMutation(trpc.workflows.importFile.mutationOptions());

  return useMutation({
    mutationFn: async (files: File[]): Promise<ImportResult> => {
      const result: ImportResult = { added: [], problems: [] };
      const report = (file: File, message: string) =>
        result.problems.push({ fileName: file.name, message });

      for (const [index, file] of files.entries()) {
        if (index >= MAX_WORKFLOW_FILES) {
          report(file, `Add up to ${MAX_WORKFLOW_FILES} files at a time.`);
          continue;
        }
        if (result.limitError) {
          report(file, "Not added, because your plan is full.");
          continue;
        }
        const sizeProblem = getFileSizeProblem(file.size);
        if (sizeProblem) {
          report(file, sizeProblem);
          continue;
        }
        try {
          const text = await file.text();
          const { id, name } = await importFile.mutateAsync({ text });
          result.added.push({ id, name });
        } catch (error) {
          if (isOverLimit(error)) result.limitError = error;
          report(
            file,
            error instanceof Error ? error.message : "This file can't be read.",
          );
        }
      }
      return result;
    },
    onSettled: () => {
      queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
    },
  });
};

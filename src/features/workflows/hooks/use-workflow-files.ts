import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRefreshShell } from "@/features/account/hooks/use-shell";
import { useTRPC } from "@/trpc/client";
import {
  getFileSizeProblem,
  getWorkflowFileName,
  MAX_WORKFLOW_BUNDLE_BYTES,
  MAX_WORKFLOW_FILES,
  splitWorkflowBundle,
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

export const useDownloadAllWorkflows = () => {
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  return useMutation({
    mutationFn: () =>
      queryClient.fetchQuery({
        ...trpc.workflows.exportAll.queryOptions(),
        staleTime: 0,
        gcTime: 0,
        retry: false,
      }),
    onSuccess: (bundle) => {
      const day = new Date().toISOString().slice(0, 10);
      const { length } = bundle.workflows;
      saveFile(
        getWorkflowFileName(`m9m-workflows-${day}`),
        toWorkflowFileText(bundle),
      );
      toast.success(
        `Downloaded ${length} ${length === 1 ? "workflow" : "workflows"}`,
        {
          description:
            "Keys and credentials are not in the file. The text in your steps is.",
        },
      );
    },
    onError: (error) => {
      toast.error("Couldn't download your workflows", {
        description: error.message,
      });
    },
  });
};

const readImportFile = async (file: File) => {
  const sizeProblem = getFileSizeProblem(file.size);
  if (sizeProblem && file.size > MAX_WORKFLOW_BUNDLE_BYTES) {
    return { problem: sizeProblem, parts: [] };
  }
  const text = await file.text();
  const bundle = splitWorkflowBundle(text);
  if (bundle) {
    return { problem: null, parts: bundle };
  }
  return { problem: sizeProblem, parts: [{ name: file.name, text }] };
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
  const refreshShell = useRefreshShell();
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const importFile = useMutation(trpc.workflows.importFile.mutationOptions());

  return useMutation({
    mutationFn: async (files: File[]): Promise<ImportResult> => {
      const result: ImportResult = { added: [], problems: [] };
      const report = (file: { name: string }, message: string) =>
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
        const { problem, parts } = await readImportFile(file).catch(() => ({
          problem: "This file can't be read.",
          parts: [],
        }));
        if (problem) {
          report(file, problem);
          continue;
        }
        for (const part of parts) {
          if (result.limitError) {
            report(part, "Not added, because your plan is full.");
            continue;
          }
          try {
            const { id, name } = await importFile.mutateAsync({
              text: part.text,
            });
            result.added.push({ id, name });
          } catch (error) {
            if (isOverLimit(error)) result.limitError = error;
            report(
              part,
              error instanceof Error
                ? error.message
                : "This file can't be read.",
            );
          }
        }
      }
      return result;
    },
    onSettled: () => {
      refreshShell();
      queryClient.invalidateQueries(trpc.workflows.getMany.pathFilter());
    },
  });
};

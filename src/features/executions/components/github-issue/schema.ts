import { z } from "zod";
import { variableNameSchema } from "@/features/executions/lib/variable-name";
import { GITHUB_ISSUE_CONFIG, REPO_PROBLEM, readRepo } from "./config";

export const githubIssueFormSchema = z.object({
  variableName: variableNameSchema,
  credentialId: z.string().min(1, "Add your GitHub token first"),
  repo: z
    .string()
    .trim()
    .min(1, "Choose a repository")
    .refine(
      (value) => !value || value.includes("{{") || readRepo(value) !== null,
      { message: REPO_PROBLEM },
    )
    .transform((value) => readRepo(value) ?? value),
  title: z.string().trim().min(1, "Write a title").max(5_000),
  content: z
    .string()
    .max(GITHUB_ISSUE_CONFIG.contentMax, "This description is too long"),
  labels: z.string().trim().max(2_000),
});

export type GithubIssueFormValues = z.infer<typeof githubIssueFormSchema>;

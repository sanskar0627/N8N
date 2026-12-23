import { NonRetriableError } from "inngest";
import { createGithubIssue } from "@/features/executions/lib/github";
import { splitList } from "@/features/executions/lib/plain-values";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import { truncateText } from "@/features/executions/lib/webhook-message";
import type { NodeExecutor } from "@/features/executions/types";
import { GITHUB_ISSUE_CONFIG, REPO_PROBLEM, readRepo } from "./config";

type GithubIssueData = {
  variableName?: string;
  accessToken?: string;
  repo?: string;
  title?: string;
  content?: string;
  labels?: string;
};

const LABEL = "GitHub issue step";

const fail = (message: string) => new NonRetriableError(`${LABEL}: ${message}`);

export const githubIssueExecutor: NodeExecutor<GithubIssueData> = async ({
  data,
  nodeId,
  context,
  step,
  signal,
}) => {
  const { variableName, accessToken } = data;
  if (!accessToken) {
    throw fail("Choose a GitHub token in the step's settings.");
  }
  if (!variableName) {
    throw fail("Variable name is required.");
  }

  const repoTemplate = data.repo ?? "";
  const repo = readRepo(resolveTemplate(repoTemplate, context, "repository"));
  if (!repo) {
    throw fail(
      `${REPO_PROBLEM}.${describeMissingVariables(repoTemplate, context)}`,
    );
  }

  const titleTemplate = data.title ?? "";
  const title = truncateText(
    resolveTemplate(titleTemplate, context, "title")
      .replace(/\s+/g, " ")
      .trim(),
    GITHUB_ISSUE_CONFIG.titleMax,
  );
  if (!title) {
    throw fail(
      `The title is empty.${describeMissingVariables(titleTemplate, context)}`,
    );
  }
  const body = truncateText(
    resolveTemplate(data.content ?? "", context, "description"),
    GITHUB_ISSUE_CONFIG.contentMax,
  );
  const labels = splitList(
    resolveTemplate(data.labels ?? "", context, "labels"),
  )
    .slice(0, GITHUB_ISSUE_CONFIG.maxLabels)
    .map((label) => truncateText(label, GITHUB_ISSUE_CONFIG.labelMax));

  return await step.run(nodeStepId("github-issue", nodeId), async () => {
    const issue = await createGithubIssue(
      accessToken,
      repo,
      { title, body, labels },
      { label: LABEL, signal },
    );
    return {
      ...context,
      [variableName]: {
        issueUrl: issue.url,
        issueNumber: issue.number,
        issueTitle: title,
        issueRepo: repo,
        issueLabels: issue.labels,
      },
    };
  });
};

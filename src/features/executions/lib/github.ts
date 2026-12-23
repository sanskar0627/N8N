import { NonRetriableError } from "inngest";
import { asRecord } from "@/features/executions/lib/record";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";
import {
  createInService,
  getFromService,
  type ServiceResponse,
} from "@/features/executions/lib/service-request";

export type GithubRepo = { name: string; isPrivate: boolean };

const API = "https://api.github.com";
const REPOS_PER_PAGE = 100;
const MAX_REPO_PAGES = 5;

const text = (value: unknown) => (typeof value === "string" ? value : "");

const getHeaders = (token: string) => ({
  Accept: "application/vnd.github+json",
  Authorization: `Bearer ${token}`,
  "User-Agent": "M9M",
  "X-GitHub-Api-Version": "2022-11-28",
});

const describeAccessProblem = ({ status, body }: ServiceResponse) => {
  const detail = text(body.message);
  if (status === 401) {
    return "GitHub did not accept the token. It may have expired. Create a new one and update the credential.";
  }
  if (status === 429 || /rate limit/i.test(detail)) {
    return "GitHub is limiting how often this token can be used. Try again in a few minutes.";
  }
  return null;
};

const describeIssueFailure = (response: ServiceResponse, repo: string) => {
  const known = describeAccessProblem(response);
  if (known) return known;

  const { status, body } = response;
  const errors = Array.isArray(body.errors) ? body.errors.map(asRecord) : [];
  const detail = redactSecretsInText(
    [
      text(body.message),
      ...errors.map((error) => text(error.message) || text(error.field)),
    ]
      .filter(Boolean)
      .join(": "),
  ).slice(0, 300);

  if (status === 410 || /issues (?:has been|are) disabled/i.test(detail)) {
    return `Issues are turned off in ${repo}. Turn them on in the repository's settings, under Features.`;
  }
  if (/archived/i.test(detail)) {
    return `${repo} is archived, so nothing can be added to it.`;
  }
  if (status === 403) {
    return `This token can't create issues in ${repo}. Edit it on GitHub: include this repository, and set Issues to Read and write.`;
  }
  if (status === 404) {
    return `GitHub can't find ${repo}, or this token can't see it. Check the name, and include the repository in the token.`;
  }
  if (status >= 300 && status < 400) {
    return `${repo} was renamed or moved. Choose the repository again in the step's settings.`;
  }
  return `GitHub did not accept the issue${detail ? ` (${detail})` : ""}.`;
};

export const createGithubIssue = async (
  token: string,
  repo: string,
  issue: { title: string; body: string; labels: string[] },
  { label, signal }: { label: string; signal?: AbortSignal },
) => {
  const response = await createInService({
    label,
    service: "GitHub",
    thing: "issue",
    whereToLook: repo,
    url: `${API}/repos/${repo}/issues`,
    headers: getHeaders(token),
    payload: {
      title: issue.title,
      ...(issue.body ? { body: issue.body } : {}),
      ...(issue.labels.length > 0 ? { labels: issue.labels } : {}),
    },
    signal,
  });
  if (!response.ok) {
    throw new NonRetriableError(
      `${label}: ${describeIssueFailure(response, repo)}`,
    );
  }

  const { number, html_url, labels } = response.body;
  return {
    number: typeof number === "number" ? number : null,
    url: text(html_url),
    labels: (Array.isArray(labels) ? labels : []).flatMap((entry) =>
      typeof entry === "string" ? entry : text(asRecord(entry).name) || [],
    ),
  };
};

export const listGithubRepos = async (
  token: string,
  signal?: AbortSignal,
): Promise<{ repos: GithubRepo[]; hasMore: boolean }> => {
  const repos: GithubRepo[] = [];
  for (let page = 1; page <= MAX_REPO_PAGES; page++) {
    const response = await getFromService({
      label: "GitHub",
      service: "GitHub",
      url: `${API}/user/repos?sort=pushed&per_page=${REPOS_PER_PAGE}&page=${page}`,
      headers: getHeaders(token),
      signal,
    });
    if (!response.ok) {
      throw new NonRetriableError(
        `GitHub: ${describeAccessProblem(response) ?? "The list of repositories could not be loaded. Type the name instead."}`,
      );
    }

    const found = Array.isArray(response.json) ? response.json : [];
    for (const entry of found.map(asRecord)) {
      const name = text(entry.full_name);
      if (!name || entry.archived === true || entry.has_issues === false) {
        continue;
      }
      repos.push({ name, isPrivate: entry.private === true });
    }
    if (found.length < REPOS_PER_PAGE) return { repos, hasMore: false };
  }
  return { repos, hasMore: true };
};

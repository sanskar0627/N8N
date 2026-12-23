export const GITHUB_ISSUE_CONFIG = {
  icon: "/logos/github.svg",
  outputField: "issueUrl",
  titleMax: 256,
  contentMax: 65_000,
  labelMax: 50,
  maxLabels: 20,
  setupSteps: [
    "On GitHub, open Settings, Developer settings, Personal access tokens, Fine-grained tokens",
    "Press Generate new token and choose the repositories it may use",
    "Under Permissions, add Issues and set it to Read and write",
    "Generate the token, copy it and add it here",
  ],
} as const;

const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,99}\/[A-Za-z0-9._-]{1,100}$/;

export const readRepo = (value: string): string | null => {
  const repo = value
    .trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "")
    .replace(/[?#].*$/, "")
    .replace(/^([^/]+\/[^/]+)\/.*$/, "$1")
    .replace(/\.git$/, "");
  return REPO.test(repo) && !/\/\.{1,2}$/.test(repo) ? repo : null;
};

export const REPO_PROBLEM =
  "Write the repository as owner/name, such as octocat/hello-world";

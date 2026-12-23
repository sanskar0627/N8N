export const GITHUB_EVENT_CHOICES = [
  {
    id: "push",
    label: "Push",
    description: "Commits are pushed to a branch",
    events: ["push"],
  },
  {
    id: "pull_request",
    label: "Pull request",
    description: "A change is proposed",
    events: ["pull_request"],
  },
  {
    id: "issues",
    label: "Issue",
    description: "A bug or idea is reported",
    events: ["issues"],
  },
  {
    id: "release",
    label: "Release",
    description: "A version is published",
    events: ["release"],
  },
  {
    id: "star",
    label: "Star",
    description: "Someone stars the repo",
    events: ["star"],
  },
  {
    id: "comments",
    label: "Comment",
    description: "On an issue, pull request or commit",
    events: ["issue_comment", "pull_request_review_comment", "commit_comment"],
  },
] as const;

export type GithubEventChoice = (typeof GITHUB_EVENT_CHOICES)[number]["id"];

export const GITHUB_EVENT_IDS = GITHUB_EVENT_CHOICES.map(
  (choice) => choice.id,
) as [GithubEventChoice, ...GithubEventChoice[]];

export const DEFAULT_GITHUB_EVENTS: GithubEventChoice[] = ["push"];

export const readGithubEvents = (value: unknown): GithubEventChoice[] => {
  const chosen = Array.isArray(value)
    ? GITHUB_EVENT_IDS.filter((id) => value.includes(id))
    : [];
  return chosen.length > 0 ? chosen : DEFAULT_GITHUB_EVENTS;
};

export const isChosenGithubEvent = (
  event: string,
  chosen: readonly GithubEventChoice[],
) =>
  GITHUB_EVENT_CHOICES.some(
    (choice) =>
      chosen.includes(choice.id) &&
      (choice.events as readonly string[]).includes(event),
  );

const NEW_ACTIONS = ["opened", "created", "published"];

export const readOnlyNew = (value: unknown) => value !== false;

export const isNewGithubActivity = (action: unknown) =>
  action === undefined || NEW_ACTIONS.includes(String(action));

export const describeGithubEvents = (chosen: readonly GithubEventChoice[]) => {
  if (chosen.length === GITHUB_EVENT_CHOICES.length) return "On any event";
  const labels = GITHUB_EVENT_CHOICES.filter((choice) =>
    chosen.includes(choice.id),
  ).map((choice) => choice.label.toLowerCase());
  return `On ${labels.join(", ")}`;
};

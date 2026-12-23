import { asRecord } from "@/features/executions/lib/record";
import {
  describeChoices,
  readChoices,
} from "@/features/triggers/lib/event-choices";

export const GITLAB_EVENT_CHOICES = [
  {
    id: "push",
    label: "Push",
    description: "Commits are pushed to a branch",
    kinds: ["push"],
  },
  {
    id: "merge_request",
    label: "Merge request",
    description: "A change is proposed",
    kinds: ["merge_request"],
  },
  {
    id: "issue",
    label: "Issue",
    description: "A bug or idea is reported",
    kinds: ["issue", "work_item"],
  },
  {
    id: "pipeline",
    label: "Pipeline",
    description: "It passes, fails or is canceled",
    kinds: ["pipeline"],
  },
  {
    id: "tag",
    label: "Tag",
    description: "A version is tagged",
    kinds: ["tag_push"],
  },
  {
    id: "comment",
    label: "Comment",
    description: "On an issue, merge request or commit",
    kinds: ["note"],
  },
] as const;

export type GitlabEventChoice = (typeof GITLAB_EVENT_CHOICES)[number]["id"];

export const readGitlabEvents = (value: unknown): GitlabEventChoice[] =>
  readChoices(GITLAB_EVENT_CHOICES, value, ["push"]);

export const describeGitlabEvents = (chosen: readonly GitlabEventChoice[]) =>
  describeChoices(GITLAB_EVENT_CHOICES, chosen);

const FINISHED_PIPELINES = ["success", "failed", "canceled"];
const NEW_ACTIONS = ["open", "create"];
const NO_COMMIT = /^0+$/;

export const isWantedGitlabEvent = (
  payload: Record<string, unknown>,
  chosen: readonly GitlabEventChoice[],
  onlyNew: boolean,
) => {
  const kind = String(payload.object_kind ?? "");
  const isChosen = GITLAB_EVENT_CHOICES.some(
    ({ id, kinds }) =>
      chosen.includes(id) && (kinds as readonly string[]).includes(kind),
  );
  if (!isChosen) return false;

  const { status, action } = asRecord(payload.object_attributes);
  if (kind === "pipeline") return FINISHED_PIPELINES.includes(String(status));
  if (!onlyNew) return true;
  if (kind === "tag_push") return !NO_COMMIT.test(String(payload.after ?? ""));
  return action === undefined || NEW_ACTIONS.includes(String(action));
};

import { readOnlyNew } from "@/features/triggers/components/github-trigger/events";
import {
  isWantedGitlabEvent,
  readGitlabEvents,
} from "@/features/triggers/components/gitlab-trigger/events";
import {
  buildGitlabData,
  getGitlabDelivery,
} from "@/features/triggers/components/gitlab-trigger/utils";
import { isSameSecret } from "@/features/triggers/lib/verify-signature";
import { createTriggerReceiver } from "@/features/triggers/server/trigger-receiver";
import { NodeType } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

export const POST = createTriggerReceiver({
  name: "gitlab",
  type: NodeType.GITLAB_TRIGGER,
  refusal:
    "The secret token doesn't match. Copy the URL and the secret token from the GitLab step in M9M again.",
  isAuthentic: (_body, headers, secret) =>
    isSameSecret(headers.get("x-gitlab-token"), secret),
  read: ({ headers, payload, settings }) =>
    isWantedGitlabEvent(
      payload,
      readGitlabEvents(settings.events),
      readOnlyNew(settings.onlyNew),
    )
      ? {
          data: buildGitlabData(payload),
          delivery: getGitlabDelivery(headers),
        }
      : { ignored: "This event isn't chosen in the GitLab step" },
});

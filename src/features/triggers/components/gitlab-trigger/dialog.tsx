"use client";

import type { StepDialogProps } from "@/features/editor/lib/step-form";
import type { ConnectionValues } from "@/features/triggers/components/connection-setup";
import { CopyField } from "@/features/triggers/components/copy-field";
import { RepositoryTriggerDialog } from "@/features/triggers/components/repository-trigger-dialog";
import { Term } from "@/features/triggers/components/setup-steps";
import { NodeType } from "@/generated/prisma/enums";
import { GITLAB_EVENT_CHOICES, readGitlabEvents } from "./events";

const GitlabSteps = ({ url, secret }: ConnectionValues) => (
  <>
    <li>
      On GitLab, open your project and go to <Term>Settings</Term>,{" "}
      <Term>Webhooks</Term>, then <Term>Add new webhook</Term>.
    </li>
    <li>
      <div className="space-y-3 text-foreground">
        <CopyField label="Copy this into URL" value={url} />
        <CopyField
          label="Copy this into Secret token"
          value={secret}
          isSecret
        />
      </div>
      <p className="mt-2">
        If GitLab offers a signing token too, leave that one out.
      </p>
    </li>
    <li>
      Under <Term>Trigger</Term>, tick the same events you ticked above.
    </li>
    <li>
      Click <Term>Add webhook</Term>. Next to it, open <Term>Test</Term> and
      pick <Term>Push events</Term>. This page then shows Connected.
    </li>
  </>
);

const GITLAB = {
  type: NodeType.GITLAB_TRIGGER,
  name: "GitLab",
  icon: "/logos/gitlab.svg",
  path: "/api/webhooks/gitlab",
  choices: GITLAB_EVENT_CHOICES,
  readEvents: readGitlabEvents,
  onlyNewText: "Skips edits, merges and closes.",
  steps: GitlabSteps,
};

export const GitlabTriggerDialog = (props: StepDialogProps) => (
  <RepositoryTriggerDialog {...props} service={GITLAB} />
);

"use client";

import type { StepDialogProps } from "@/features/editor/lib/step-form";
import type { ConnectionValues } from "@/features/triggers/components/connection-setup";
import { CopyField } from "@/features/triggers/components/copy-field";
import { RepositoryTriggerDialog } from "@/features/triggers/components/repository-trigger-dialog";
import { Term } from "@/features/triggers/components/setup-steps";
import { NodeType } from "@/generated/prisma/enums";
import { GITHUB_EVENT_CHOICES, readGithubEvents } from "./events";

const GithubSteps = ({ url, secret }: ConnectionValues) => (
  <>
    <li>
      On GitHub, open your repo and go to <Term>Settings</Term>,{" "}
      <Term>Webhooks</Term>, then <Term>Add webhook</Term>.
    </li>
    <li>
      <div className="space-y-3 text-foreground">
        <CopyField label="Copy this into Payload URL" value={url} />
        <CopyField label="Copy this into Secret" value={secret} isSecret />
      </div>
    </li>
    <li>
      Set Content type to <Term>application/json</Term>.
    </li>
    <li>
      Choose <Term>Send me everything</Term>. Only the events you ticked above
      run this workflow.
    </li>
    <li>
      Click <Term>Add webhook</Term>. This page shows Connected a moment later.
    </li>
  </>
);

const GITHUB = {
  type: NodeType.GITHUB_TRIGGER,
  name: "GitHub",
  icon: "github",
  path: "/api/webhooks/github",
  choices: GITHUB_EVENT_CHOICES,
  readEvents: readGithubEvents,
  onlyNewText: "Skips edits, labels, merges and closes.",
  steps: GithubSteps,
};

export const GithubTriggerDialog = (props: StepDialogProps) => (
  <RepositoryTriggerDialog {...props} service={GITHUB} />
);

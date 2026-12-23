"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { getCredentialTypeForNode } from "@/features/credentials/config";
import {
  CredentialField,
  type CredentialForm,
} from "@/features/editor/components/credential-field";
import {
  OptionPicker,
  PickerLink,
} from "@/features/editor/components/option-picker";
import { SetupHelp } from "@/features/editor/components/setup-help";
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import { useGithubRepos } from "@/features/executions/hooks/use-step-options";
import { NodeType } from "@/generated/prisma/enums";
import { GITHUB_ISSUE_CONFIG } from "./config";
import { type GithubIssueFormValues, githubIssueFormSchema } from "./schema";

export const GithubIssueDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const data = node.data as Partial<GithubIssueFormValues>;
  const form = useForm<GithubIssueFormValues>({
    resolver: zodResolver(
      githubIssueFormSchema.superRefine(
        refineStep(takenNames, ["repo", "title", "content", "labels"]),
      ),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      credentialId: data.credentialId ?? "",
      repo: data.repo ?? "",
      title: data.title ?? "",
      content: data.content ?? "",
      labels: data.labels ?? "",
    },
  });
  const [isTyping, setIsTyping] = useState(() =>
    Boolean(data.repo?.includes("{{")),
  );
  const credentialId = form.watch("credentialId");
  const repo = form.watch("repo");
  const list = useGithubRepos(credentialId);
  const repos = list.data?.repos ?? [];
  const isTypedIn = isTyping || list.isError;

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Creates an issue in a GitHub repository."
      toNodeData={(values) => values}
      onClose={onClose}
    >
      <div className="space-y-3">
        <CredentialField
          form={form as unknown as CredentialForm}
          label="GitHub token"
          type={getCredentialTypeForNode(NodeType.GITHUB_ISSUE)}
          hasStoredSecret={false}
        />
        <SetupHelp
          title="How to get a token"
          steps={GITHUB_ISSUE_CONFIG.setupSteps}
        />
      </div>

      {isTypedIn ? (
        <div className="space-y-2">
          {list.isError && (
            <p className="text-sm text-amber-700">
              {list.error.message} You can type the repository below.
            </p>
          )}
          <TemplateField
            control={form.control}
            name="repo"
            label="Repository"
            placeholder="owner/name"
            groups={groups}
            description="The part after github.com/, such as octocat/hello-world."
          />
          <PickerLink
            onClick={() => {
              setIsTyping(false);
              if (list.isError) list.refetch();
            }}
          >
            {list.isError ? "Load the list again" : "Choose from a list"}
          </PickerLink>
        </div>
      ) : (
        <OptionPicker
          label="Repository"
          placeholder={
            credentialId ? "Choose a repository" : "Add your token first"
          }
          options={repos.map(({ name, isPrivate }) => ({
            id: name,
            name,
            note: isPrivate ? "Private" : undefined,
          }))}
          selectedId={repo}
          selectedName={repo}
          isLoading={list.isFetching}
          isDisabled={!credentialId || (list.isSuccess && repos.length === 0)}
          problem={form.formState.errors.repo?.message}
          onSelect={({ id }) =>
            form.setValue("repo", id, {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
          footer={
            <div className="space-y-1">
              {list.isSuccess && repos.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  This token can&apos;t see any repository. Edit it on GitHub
                  and choose the ones it may use.
                </p>
              )}
              <PickerLink onClick={() => setIsTyping(true)}>
                {list.data?.hasMore
                  ? "Not in the list? Type its name"
                  : "Type its name instead"}
              </PickerLink>
            </div>
          }
        />
      )}

      <TemplateField
        control={form.control}
        name="title"
        label="Title"
        placeholder="Checkout is broken"
        groups={groups}
      />

      <TemplateField
        control={form.control}
        name="content"
        label="Description"
        placeholder="What happened, and how to see it..."
        multiline
        groups={groups}
        description="Optional. You can use Markdown."
      />

      <TemplateField
        control={form.control}
        name="labels"
        label="Labels"
        placeholder="bug, urgent"
        groups={groups}
        description="Optional. Separate with commas. GitHub ignores them if you can't edit the repository."
      />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={GITHUB_ISSUE_CONFIG.outputField}
      />
    </StepForm>
  );
};

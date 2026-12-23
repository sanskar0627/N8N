"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { getCredentialTypeForNode } from "@/features/credentials/config";
import {
  CredentialField,
  type CredentialForm,
} from "@/features/editor/components/credential-field";
import {
  OptionPicker,
  PickerLink,
} from "@/features/editor/components/option-picker";
import { ServiceFields } from "@/features/editor/components/service-fields";
import { SetupHelp } from "@/features/editor/components/setup-help";
import { StepForm } from "@/features/editor/components/step-form";
import { TemplateField } from "@/features/editor/components/template-field";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import {
  useNotionDatabases,
  useNotionFields,
} from "@/features/executions/hooks/use-step-options";
import {
  readStepFields,
  type StepField,
} from "@/features/executions/lib/step-fields";
import { NodeType } from "@/generated/prisma/enums";
import { NOTION_CONFIG, SHARE_STEPS } from "./config";
import {
  type NotionFormValues,
  notionFormSchema,
  toServiceFieldsData,
} from "./schema";

export const NotionDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const data = node.data as Partial<NotionFormValues>;
  const form = useForm<NotionFormValues>({
    resolver: zodResolver(
      notionFormSchema.superRefine(refineStep(takenNames, ["content"])),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      credentialId: data.credentialId ?? "",
      dataSourceId: data.dataSourceId ?? "",
      databaseName: data.databaseName ?? "",
      fields: readStepFields(data.fields),
      content: data.content ?? "",
    },
  });
  const credentialId = form.watch("credentialId");
  const dataSourceId = form.watch("dataSourceId");
  const list = useNotionDatabases(credentialId);
  const known = useNotionFields(credentialId, dataSourceId);
  const databases = list.data?.databases ?? [];
  const isNothingShared = list.isSuccess && databases.length === 0;

  const { setValue } = form;
  const loadFields = useCallback(
    (fields: StepField[]) => setValue("fields", fields),
    [setValue],
  );

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Adds a page to one of your Notion databases."
      toNodeData={toServiceFieldsData}
      onClose={onClose}
    >
      <div className="space-y-3">
        <CredentialField
          form={form as unknown as CredentialForm}
          label="Notion connection"
          type={getCredentialTypeForNode(NodeType.NOTION)}
          hasStoredSecret={false}
        />
        <SetupHelp
          title="How to connect Notion"
          steps={NOTION_CONFIG.setupSteps}
        />
      </div>

      {isNothingShared && !dataSourceId ? (
        <section
          aria-live="polite"
          className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <h3 className="font-medium">No database is shared yet</h3>
          <ol className="list-decimal space-y-1 pl-5">
            {SHARE_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={list.isFetching}
            onClick={() => list.refetch()}
          >
            {list.isFetching ? "Looking..." : "Look again"}
          </Button>
        </section>
      ) : (
        <OptionPicker
          label="Database"
          placeholder={
            credentialId ? "Choose a database" : "Add your connection first"
          }
          options={databases}
          selectedId={dataSourceId}
          selectedName={form.watch("databaseName") || "Chosen database"}
          isLoading={list.isFetching}
          isDisabled={!credentialId || list.isError}
          problem={
            list.error?.message ?? form.formState.errors.dataSourceId?.message
          }
          onSelect={({ id, name }) => {
            if (id === dataSourceId) return;
            form.setValue("fields", []);
            form.setValue("databaseName", name);
            form.setValue("dataSourceId", id, { shouldDirty: true });
            form.clearErrors(["dataSourceId", "fields"]);
          }}
          footer={
            credentialId && !list.isFetching ? (
              <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                {!list.isError && (
                  <span>
                    Not in the list? In Notion, open it, press •••, then
                    Connections, and add yours.
                  </span>
                )}
                <PickerLink onClick={() => list.refetch()}>
                  Look again
                </PickerLink>
              </div>
            ) : null
          }
        />
      )}

      {known.isError && (
        <p className="text-sm text-destructive">
          {known.error.message}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => known.refetch()}
          >
            Try again
          </button>
        </p>
      )}
      {dataSourceId && (
        <ServiceFields
          key={dataSourceId}
          control={form.control}
          name="fields"
          title="What to fill in"
          service="Notion"
          known={known.data}
          isLoading={known.isLoading}
          groups={groups}
          onLoad={loadFields}
        />
      )}

      <TemplateField
        control={form.control}
        name="content"
        label="Page text"
        placeholder="What to write on the page..."
        multiline
        groups={groups}
        description="Optional. Leave an empty line to start a new paragraph."
      />

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={NOTION_CONFIG.outputField}
      />
    </StepForm>
  );
};

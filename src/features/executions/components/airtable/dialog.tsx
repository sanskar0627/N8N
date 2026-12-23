"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useState } from "react";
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
import { ServiceFields } from "@/features/editor/components/service-fields";
import { SetupHelp } from "@/features/editor/components/setup-help";
import { StepForm } from "@/features/editor/components/step-form";
import { VariableNameField } from "@/features/editor/components/variable-name-field";
import {
  refineStep,
  type StepDialogProps,
} from "@/features/editor/lib/step-form";
import {
  useAirtableBases,
  useAirtableTables,
} from "@/features/executions/hooks/use-step-options";
import {
  readStepFields,
  type StepField,
} from "@/features/executions/lib/step-fields";
import { NodeType } from "@/generated/prisma/enums";
import { toServiceFieldsData } from "../notion/schema";
import { AIRTABLE_CONFIG, isTableId } from "./config";
import { ManualFields, ManualTable } from "./manual-fields";
import { type AirtableFormValues, airtableFormSchema } from "./schema";

export const AirtableDialog = ({
  node,
  groups,
  takenNames,
  defaultVariableName,
  onClose,
}: StepDialogProps) => {
  const data = node.data as Partial<AirtableFormValues>;
  const savedFields = readStepFields(data.fields);
  const form = useForm<AirtableFormValues>({
    resolver: zodResolver(
      airtableFormSchema.superRefine(refineStep(takenNames, [])),
    ),
    defaultValues: {
      variableName: defaultVariableName,
      credentialId: data.credentialId ?? "",
      baseId: data.baseId ?? "",
      tableId: data.tableId ?? "",
      tableName: data.tableName ?? "",
      fields: savedFields,
    },
  });
  const [wantsManual, setWantsManual] = useState(() =>
    savedFields.some(({ id }) => id === ""),
  );
  const credentialId = form.watch("credentialId");
  const baseId = form.watch("baseId");
  const tableId = form.watch("tableId");
  const bases = useAirtableBases(credentialId);
  const isManual = wantsManual || bases.isError;
  const tables = useAirtableTables(credentialId, isManual ? "" : baseId);
  const table = tables.data?.find(({ id }) => id === tableId);
  const { errors } = form.formState;

  const { setValue } = form;
  const loadFields = useCallback(
    (fields: StepField[]) => setValue("fields", fields),
    [setValue],
  );

  const chooseTable = (id: string, name: string) => {
    form.setValue("fields", []);
    form.setValue("tableName", name);
    form.setValue("tableId", id, { shouldDirty: true });
    form.clearErrors(["baseId", "tableId", "fields"]);
  };

  return (
    <StepForm
      form={form}
      nodeId={node.id}
      nodeType={node.type}
      description="Adds a record to an Airtable table."
      toNodeData={(values) =>
        toServiceFieldsData(isManual ? { ...values, tableName: "" } : values)
      }
      onClose={onClose}
    >
      <div className="space-y-3">
        <CredentialField
          form={form as unknown as CredentialForm}
          label="Airtable token"
          type={getCredentialTypeForNode(NodeType.AIRTABLE)}
          hasStoredSecret={false}
        />
        <SetupHelp
          title="How to get a token"
          steps={AIRTABLE_CONFIG.setupSteps}
        />
      </div>

      {isManual ? (
        <>
          <div className="space-y-3">
            {bases.isError && (
              <p className="text-sm text-amber-700">{bases.error.message}</p>
            )}
            <ManualTable form={form} />
            <PickerLink
              onClick={() => {
                setWantsManual(false);
                if (bases.isError) bases.refetch();
                if (!isTableId(tableId)) form.setValue("tableId", "");
              }}
            >
              {bases.isError ? "Load my tables again" : "Choose from a list"}
            </PickerLink>
          </div>
          <ManualFields form={form} groups={groups} />
        </>
      ) : (
        <>
          <div className="space-y-3">
            <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
              <OptionPicker
                label="Base"
                placeholder={
                  credentialId ? "Choose a base" : "Add your token first"
                }
                options={bases.data ?? []}
                selectedId={baseId}
                selectedName={baseId}
                isLoading={bases.isFetching}
                isDisabled={
                  !credentialId || (bases.isSuccess && bases.data.length === 0)
                }
                problem={errors.baseId?.message}
                onSelect={({ id }) => {
                  if (id === baseId) return;
                  form.setValue("baseId", id, { shouldDirty: true });
                  chooseTable("", "");
                }}
              />
              <OptionPicker
                label="Table"
                placeholder={baseId ? "Choose a table" : "Choose a base first"}
                options={tables.data ?? []}
                selectedId={tableId}
                selectedName={form.watch("tableName") || tableId}
                isLoading={tables.isFetching}
                isDisabled={!baseId || tables.isError}
                problem={
                  tables.error?.message ??
                  (baseId ? errors.tableId?.message : undefined)
                }
                onSelect={({ id, name }) => {
                  if (id !== tableId) chooseTable(id, name);
                }}
              />
            </div>
            {bases.isSuccess && bases.data.length === 0 && (
              <p className="text-sm text-muted-foreground">
                This token can&apos;t add to any base. Edit it in Airtable and
                add your base under Access.
              </p>
            )}
            {credentialId && (
              <PickerLink
                onClick={() => {
                  setWantsManual(true);
                  form.setValue(
                    "fields",
                    form
                      .getValues("fields")
                      .filter(({ value }) => value.trim()),
                  );
                }}
              >
                Fill in the table myself
              </PickerLink>
            )}
          </div>

          {tableId && (
            <ServiceFields
              key={tableId}
              control={form.control}
              name="fields"
              title="What to fill in"
              service="Airtable"
              known={table}
              isLoading={tables.isLoading}
              groups={groups}
              onLoad={loadFields}
            />
          )}
          {tables.isSuccess && tableId && !table && (
            <p className="text-sm text-destructive">
              This table is no longer in the base. Choose another one.
            </p>
          )}
        </>
      )}

      <VariableNameField
        control={form.control}
        name="variableName"
        outputPath={AIRTABLE_CONFIG.outputField}
      />
    </StepForm>
  );
};

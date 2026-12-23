import { NonRetriableError } from "inngest";
import { createAirtableRecord } from "@/features/executions/lib/airtable";
import { readStepFields } from "@/features/executions/lib/step-fields";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import type { NodeExecutor } from "@/features/executions/types";
import { FieldValueError } from "../notion/fields";
import { toAirtableValue } from "./fields";

type AirtableData = {
  variableName?: string;
  accessToken?: string;
  baseId?: string;
  tableId?: string;
  fields?: unknown;
};

const LABEL = "Airtable step";

const fail = (message: string) => new NonRetriableError(`${LABEL}: ${message}`);

export const airtableExecutor: NodeExecutor<AirtableData> = async ({
  data,
  nodeId,
  context,
  step,
  signal,
}) => {
  const { variableName, accessToken, baseId, tableId } = data;
  if (!accessToken) {
    throw fail("Choose an Airtable token in the step's settings.");
  }
  if (!baseId || !tableId) {
    throw fail("Choose a base and a table in the step's settings.");
  }
  if (!variableName) {
    throw fail("Variable name is required.");
  }

  const fields = readStepFields(data.fields);
  const values = new Map<string, unknown>();
  for (const field of fields) {
    const value = resolveTemplate(field.value, context, field.name).trim();
    if (!value) continue;
    try {
      values.set(field.id || field.name.trim(), toAirtableValue(field, value));
    } catch (error) {
      if (error instanceof FieldValueError) throw fail(error.message);
      throw error;
    }
  }
  if (values.size === 0) {
    throw fail(
      `All fields are empty, so there is nothing to add.${describeMissingVariables(fields.map(({ value }) => value).join("\n"), context)}`,
    );
  }

  return await step.run(nodeStepId("airtable-record", nodeId), async () => {
    const record = await createAirtableRecord(
      accessToken,
      { baseId, tableId, fields: Object.fromEntries(values) },
      { label: LABEL, signal },
    );
    return {
      ...context,
      [variableName]: { recordUrl: record.url, recordId: record.id },
    };
  });
};

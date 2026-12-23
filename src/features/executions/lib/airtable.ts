import { NonRetriableError } from "inngest";
import {
  isBaseId,
  isTableId,
  isTableName,
} from "@/features/executions/components/airtable/config";
import { readAirtableFields } from "@/features/executions/components/airtable/fields";
import { asRecord } from "@/features/executions/lib/record";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";
import {
  createInService,
  getFromService,
  type ServiceResponse,
} from "@/features/executions/lib/service-request";

const API = "https://api.airtable.com/v0";
const MAX_BASE_PAGES = 3;

const text = (value: unknown) => (typeof value === "string" ? value : "");

const getHeaders = (token: string) => ({ Authorization: `Bearer ${token}` });

const readError = ({ body }: ServiceResponse) => {
  const error = asRecord(body.error);
  return {
    type: text(body.error) || text(error.type),
    detail: redactSecretsInText(text(error.message)).slice(0, 300),
  };
};

const describeAccessProblem = ({ status }: ServiceResponse) => {
  if (status === 401) {
    return "Airtable did not accept the token. Create a new one and update the credential.";
  }
  if (status === 429) {
    return "Airtable is busy with too many requests. Wait half a minute and try again.";
  }
  return null;
};

const describeRecordFailure = (response: ServiceResponse) => {
  const known = describeAccessProblem(response);
  if (known) return known;

  const { type, detail } = readError(response);
  if (response.status === 403 || response.status === 404) {
    return "Airtable can't find this table, or the token isn't allowed to add to it. Give the token access to the base and the scope data.records:write, then check the base and table.";
  }
  if (type === "UNKNOWN_FIELD_NAME") {
    return `The table doesn't have one of these fields (${detail}). Open the step's settings to load its fields again.`;
  }
  return `Airtable did not accept the record${detail || type ? ` (${detail || type})` : ""}.`;
};

const describeListFailure = (response: ServiceResponse) =>
  describeAccessProblem(response) ??
  (response.status === 403
    ? "This token can't show your bases and tables. Add the scope schema.bases:read to it in Airtable, or fill in the table yourself."
    : "Airtable's list could not be loaded. Try again, or fill in the table yourself.");

const getList = async (token: string, path: string, signal?: AbortSignal) => {
  const response = await getFromService({
    label: "Airtable",
    service: "Airtable",
    url: `${API}/meta/${path}`,
    headers: getHeaders(token),
    signal,
  });
  if (!response.ok) {
    throw new NonRetriableError(`Airtable: ${describeListFailure(response)}`);
  }
  return response.body;
};

export const listAirtableBases = async (
  token: string,
  signal?: AbortSignal,
) => {
  const bases: { id: string; name: string }[] = [];
  let offset = "";
  for (let page = 0; page < MAX_BASE_PAGES; page++) {
    const body = await getList(
      token,
      `bases${offset ? `?offset=${encodeURIComponent(offset)}` : ""}`,
      signal,
    );
    for (const entry of Array.isArray(body.bases) ? body.bases : []) {
      const { id, name, permissionLevel } = asRecord(entry);
      if (["none", "read", "comment"].includes(text(permissionLevel))) continue;
      if (isBaseId(text(id))) bases.push({ id: text(id), name: text(name) });
    }
    offset = text(body.offset);
    if (!offset) break;
  }
  return bases;
};

export const listAirtableTables = async (
  token: string,
  baseId: string,
  signal?: AbortSignal,
) => {
  if (!isBaseId(baseId)) {
    throw new NonRetriableError("Airtable: Choose a base first.");
  }
  const { tables } = await getList(token, `bases/${baseId}/tables`, signal);
  return (Array.isArray(tables) ? tables : []).map(asRecord).map((table) => ({
    id: text(table.id),
    name: text(table.name),
    ...readAirtableFields(table),
  }));
};

export const createAirtableRecord = async (
  token: string,
  record: {
    baseId: string;
    tableId: string;
    fields: Record<string, unknown>;
  },
  { label, signal }: { label: string; signal?: AbortSignal },
) => {
  const { baseId, tableId, fields } = record;
  if (!isBaseId(baseId) || !isTableName(tableId)) {
    throw new NonRetriableError(
      `${label}: Choose a base and a table in the step's settings.`,
    );
  }

  const response = await createInService({
    label,
    service: "Airtable",
    thing: "record",
    whereToLook: "the table",
    url: `${API}/${baseId}/${encodeURIComponent(tableId)}`,
    headers: getHeaders(token),
    payload: { fields, typecast: true },
    signal,
  });
  if (!response.ok) {
    throw new NonRetriableError(`${label}: ${describeRecordFailure(response)}`);
  }

  const id = text(response.body.id);
  return {
    id,
    url: isTableId(tableId)
      ? `https://airtable.com/${baseId}/${tableId}/${id}`
      : `https://airtable.com/${baseId}`,
  };
};

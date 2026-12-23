export const AIRTABLE_CONFIG = {
  icon: "/logos/airtable.svg",
  outputField: "recordUrl",
  setupSteps: [
    "Open airtable.com/create/tokens and press Create new token",
    "Add the scopes data.records:write and schema.bases:read. The second one lets M9M show your tables",
    "Under Access, add the base you want to use",
    "Create the token, copy it and add it here",
  ],
} as const;

const BASE_ID = /^app[A-Za-z0-9]{8,30}$/;
const TABLE_ID = /^tbl[A-Za-z0-9]{8,30}$/;

export const isBaseId = (value: string) => BASE_ID.test(value);
export const isTableId = (value: string) => TABLE_ID.test(value);

export const isTableName = (value: string) =>
  value.length <= 255 && !/^\.{0,2}$/.test(value);

export const readAirtableLink = (value: string) => {
  const match = value.match(
    /airtable\.com\/(app[A-Za-z0-9]+)\/(tbl[A-Za-z0-9]+)/,
  );
  return match ? { baseId: match[1], tableId: match[2] } : null;
};

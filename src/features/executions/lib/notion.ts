import { NonRetriableError } from "inngest";
import {
  readNotionFields,
  type toNotionBlocks,
} from "@/features/executions/components/notion/fields";
import { asRecord } from "@/features/executions/lib/record";
import { redactSecretsInText } from "@/features/executions/lib/redact-execution-output";
import {
  createInService,
  getFromService,
  postToService,
  type ServiceResponse,
} from "@/features/executions/lib/service-request";

export type NotionDatabase = { id: string; name: string };

const API = "https://api.notion.com/v1";
const MAX_SEARCH_PAGES = 3;
const DATA_SOURCE_ID = /^[0-9a-f-]{32,36}$/i;

const text = (value: unknown) => (typeof value === "string" ? value : "");

const getHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  "Notion-Version": "2026-03-11",
});

const describeFailure = ({ status, body }: ServiceResponse) => {
  const code = text(body.code);
  const detail = redactSecretsInText(text(body.message)).slice(0, 400);

  if (status === 401) {
    return "Notion did not accept the token. Copy it again from your connection's Configuration tab and update the credential.";
  }
  if (status === 403 && code !== "restricted_resource") {
    return `Notion refused this${detail ? ` (${detail})` : ""}.`;
  }
  if (status === 403) {
    return "Your Notion connection isn't allowed to do this. On its Configuration tab, turn on Read content and Insert content.";
  }
  if (status === 404) {
    return "Notion can't find this database, or it isn't shared with your connection. In Notion, open the database, press the ••• menu, then Connections, and add it.";
  }
  if (status === 429) {
    return "Notion is limiting how much this connection can do. Try again in a minute.";
  }
  if (status === 409) {
    return "Something else was changing this database, so Notion did not add the page. Run it again.";
  }
  if (status >= 500) {
    return "Notion is having problems right now. Try again in a few minutes.";
  }
  if (
    /is not a property that exists|property type|expected to be/i.test(detail)
  ) {
    return `The database in Notion was changed (${detail}). Open this step's settings to load its fields again.`;
  }
  return `Notion did not accept this${detail ? ` (${detail})` : ""}.`;
};

const assertOk = (label: string, response: ServiceResponse) => {
  if (!response.ok) {
    throw new NonRetriableError(`${label}: ${describeFailure(response)}`);
  }
};

const readTitle = (title: unknown) =>
  (Array.isArray(title) ? title : [])
    .map((part) => text(asRecord(part).plain_text))
    .join("")
    .trim();

export const listNotionDatabases = async (
  token: string,
  signal?: AbortSignal,
): Promise<{ databases: NotionDatabase[]; hasMore: boolean }> => {
  const databases: NotionDatabase[] = [];
  let cursor = "";
  for (let page = 0; page < MAX_SEARCH_PAGES; page++) {
    const response = await postToService({
      label: "Notion",
      service: "Notion",
      url: `${API}/search`,
      headers: getHeaders(token),
      payload: {
        filter: { property: "object", value: "data_source" },
        sort: { timestamp: "last_edited_time", direction: "descending" },
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      },
      signal,
      isRepeatable: (result) => result === null || result.status >= 500,
    });
    assertOk("Notion", response);

    const { results, has_more, next_cursor } = response.body;
    for (const entry of (Array.isArray(results) ? results : []).map(asRecord)) {
      const id = text(entry.id);
      if (entry.object !== "data_source" || !id || entry.in_trash === true) {
        continue;
      }
      databases.push({
        id,
        name: readTitle(entry.title) || "Untitled database",
      });
    }
    cursor = text(next_cursor);
    if (has_more !== true || !cursor) return { databases, hasMore: false };
  }
  return { databases, hasMore: true };
};

const assertId = (label: string, id: string) => {
  if (!DATA_SOURCE_ID.test(id)) {
    throw new NonRetriableError(
      `${label}: Choose a database in the step's settings.`,
    );
  }
};

export const getNotionDatabaseFields = async (
  token: string,
  id: string,
  signal?: AbortSignal,
) => {
  assertId("Notion", id);
  const response = await getFromService({
    label: "Notion",
    service: "Notion",
    url: `${API}/data_sources/${id}`,
    headers: getHeaders(token),
    signal,
  });
  assertOk("Notion", response);
  return readNotionFields(response.body.properties);
};

export const createNotionPage = async (
  token: string,
  page: {
    dataSourceId: string;
    properties: Record<string, unknown>;
    children: ReturnType<typeof toNotionBlocks>;
  },
  { label, signal }: { label: string; signal?: AbortSignal },
) => {
  assertId(label, page.dataSourceId);
  const response = await createInService({
    label,
    service: "Notion",
    thing: "page",
    whereToLook: "the database",
    url: `${API}/pages`,
    headers: getHeaders(token),
    payload: {
      parent: { type: "data_source_id", data_source_id: page.dataSourceId },
      properties: page.properties,
      ...(page.children.length > 0 ? { children: page.children } : {}),
    },
    signal,
  });
  assertOk(label, response);
  return { id: text(response.body.id), url: text(response.body.url) };
};

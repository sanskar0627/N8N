import { NonRetriableError } from "inngest";
import { createNotionPage } from "@/features/executions/lib/notion";
import { readStepFields } from "@/features/executions/lib/step-fields";
import { nodeStepId } from "@/features/executions/lib/step-id";
import { resolveTemplate } from "@/features/executions/lib/template";
import { describeMissingVariables } from "@/features/executions/lib/template-warnings";
import { truncateText } from "@/features/executions/lib/webhook-message";
import type { NodeExecutor } from "@/features/executions/types";
import { NOTION_CONFIG } from "./config";
import { FieldValueError, toNotionBlocks, toNotionValue } from "./fields";

type NotionData = {
  variableName?: string;
  accessToken?: string;
  dataSourceId?: string;
  fields?: unknown;
  content?: string;
};

const LABEL = "Notion step";

const fail = (message: string) => new NonRetriableError(`${LABEL}: ${message}`);

export const notionExecutor: NodeExecutor<NotionData> = async ({
  data,
  nodeId,
  context,
  step,
  signal,
}) => {
  const { variableName, accessToken, dataSourceId } = data;
  if (!accessToken) {
    throw fail("Choose a Notion connection in the step's settings.");
  }
  if (!dataSourceId) {
    throw fail("Choose a database in the step's settings.");
  }
  if (!variableName) {
    throw fail("Variable name is required.");
  }

  let pageTitle = "";
  let titleTemplate = "";
  const properties = new Map<string, unknown>();
  for (const field of readStepFields(data.fields)) {
    const value = resolveTemplate(field.value, context, field.name).trim();
    if (field.type === "title") {
      pageTitle = value;
      titleTemplate = field.value;
    }
    if (!value) continue;
    try {
      properties.set(field.name, toNotionValue(field, value));
    } catch (error) {
      if (error instanceof FieldValueError) throw fail(error.message);
      throw error;
    }
  }
  if (!pageTitle) {
    throw fail(
      `The page name is empty.${describeMissingVariables(titleTemplate, context)}`,
    );
  }
  const content = truncateText(
    resolveTemplate(data.content ?? "", context, "page text"),
    NOTION_CONFIG.contentMax,
  );

  return await step.run(nodeStepId("notion-page", nodeId), async () => {
    const page = await createNotionPage(
      accessToken,
      {
        dataSourceId,
        properties: Object.fromEntries(properties),
        children: toNotionBlocks(content),
      },
      { label: LABEL, signal },
    );
    return {
      ...context,
      [variableName]: { pageUrl: page.url, pageTitle, pageId: page.id },
    };
  });
};

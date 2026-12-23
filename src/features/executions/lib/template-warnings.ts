import { getStepName } from "@/features/editor/lib/step-name";
import { asRecord } from "@/features/executions/lib/record";
import {
  collectNodeTemplates,
  collectTemplateReferences,
  formatVariablePath,
} from "@/features/executions/lib/template-variables";
import type { WorkflowContext } from "@/features/executions/types";

export const readPath = (
  context: WorkflowContext,
  parts: string[],
): unknown => {
  let value: unknown = context;
  for (const part of parts) {
    if (
      part === "length" &&
      (Array.isArray(value) || typeof value === "string")
    ) {
      return value.length;
    }
    if (!value || typeof value !== "object" || !Object.hasOwn(value, part)) {
      return undefined;
    }
    value = (value as Record<string, unknown>)[part];
  }
  return value;
};

export const describeMissingValue = (
  parts: string[],
  skippedNames: readonly string[] = [],
) =>
  skippedNames.includes(parts[0])
    ? `{{${formatVariablePath(parts)}}} was left blank because that step was skipped`
    : `{{${formatVariablePath(parts)}}} has no value, so it was left blank`;

export const getWarningLabel = (node: { data?: unknown }, fallback: string) => {
  const stepName = getStepName(node);
  if (stepName) return `"${stepName}"`;
  const { variableName } = asRecord(node.data);
  return typeof variableName === "string" ? variableName : fallback;
};

export const findTemplateWarnings = (
  node: { type: string; data?: unknown },
  context: WorkflowContext,
  skippedNames: readonly string[] = [],
): string[] => {
  const data = asRecord(node.data);
  const label = getWarningLabel(node, node.type);
  const warnings = new Set<string>();

  for (const template of collectNodeTemplates(data)) {
    try {
      for (const { parts, optional, printed } of collectTemplateReferences(
        template,
      )) {
        const path = formatVariablePath(parts);
        const value = readPath(context, parts);
        if (value === undefined && !optional) {
          warnings.add(
            `${label}: ${describeMissingValue(parts, skippedNames)}`,
          );
        } else if (
          printed &&
          value &&
          typeof value === "object" &&
          !Array.isArray(value)
        ) {
          warnings.add(
            `${label}: {{${path}}} is an object. Use {{json ${path}}} to include its contents`,
          );
        }
      }
    } catch {}
  }

  return [...warnings];
};

export const describeMissingVariables = (
  template: string,
  context: WorkflowContext,
) => {
  const missing = new Set(
    collectTemplateReferences(template)
      .filter(({ parts }) => {
        const value = readPath(context, parts);
        return value === undefined || value === null || value === "";
      })
      .map(({ parts }) => `{{${formatVariablePath(parts)}}}`),
  );
  return missing.size > 0 ? ` No value for ${[...missing].join(", ")}.` : "";
};

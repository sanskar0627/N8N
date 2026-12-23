import type { Node } from "@xyflow/react";
import type { z } from "zod";
import { suggestVariableName } from "./node-catalog";
import { getTemplateProblem } from "./template-checks";
import type { VariableGroup } from "./variables";

export interface StepDialogProps {
  node: Node;
  groups: readonly VariableGroup[];
  takenNames: readonly string[];
  defaultVariableName: string;
  onClose: () => void;
}

type Values = { variableName: string } & Record<string, unknown>;

export const refineStep =
  (takenNames: readonly string[], templateFields: readonly string[]) =>
  (values: Values, ctx: z.RefinementCtx) => {
    if (takenNames.includes(values.variableName)) {
      ctx.addIssue({
        code: "custom",
        path: ["variableName"],
        message: `Another step already uses this name. Try ${suggestVariableName(values.variableName, takenNames)}`,
      });
    }
    for (const field of templateFields) {
      const value = values[field];
      if (typeof value !== "string") continue;
      const problem = getTemplateProblem(value);
      if (problem) {
        ctx.addIssue({ code: "custom", path: [field], message: problem });
      }
    }
  };

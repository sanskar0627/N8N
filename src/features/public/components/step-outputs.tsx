import {
  isTriggerType,
  type NodeDefinition,
  type VariableTemplate,
} from "@/features/editor/lib/node-definitions";

const toPlaceholder = (
  { variableBase }: NodeDefinition,
  { path, helper, argument }: VariableTemplate,
) => {
  const full = [variableBase, path].filter(Boolean).join(".");
  return `{{${[helper, full, argument && `"${argument}"`].filter(Boolean).join(" ")}}}`;
};

export const StepOutputs = ({ definition }: { definition: NodeDefinition }) => (
  <div className="space-y-3">
    <div className="space-y-0.5">
      <h3 className="text-sm font-medium">
        {isTriggerType(definition.type) ? "Trigger" : "Step"}:{" "}
        {definition.label}
      </h3>
      <p className="text-sm text-muted-foreground">
        {definition.description}. The next steps can use this:
      </p>
    </div>
    <dl className="divide-y rounded-lg border text-sm">
      {definition.outputs.map((output) => {
        const placeholder = toPlaceholder(definition, output);
        return (
          <div
            key={placeholder}
            className="grid gap-x-4 gap-y-0.5 px-3 py-2 sm:grid-cols-2"
          >
            <dt className="font-mono text-xs leading-5 break-all">
              {placeholder}
            </dt>
            <dd className="text-muted-foreground">{output.description}</dd>
          </div>
        );
      })}
    </dl>
  </div>
);

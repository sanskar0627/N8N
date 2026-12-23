import {
  getNodeDefinition,
  type VariableTemplate,
} from "@/features/editor/lib/node-catalog";

const toToken = ({ helper, path, argument }: VariableTemplate) =>
  `{{${[helper, path, argument && `"${argument}"`].filter(Boolean).join(" ")}}}`;

export const TriggerVariables = ({ type }: { type: string }) => (
  <section className="space-y-2">
    <h3 className="text-sm font-medium">Data for the next steps</h3>
    <dl className="divide-y rounded-md border text-xs">
      {getNodeDefinition(type)?.outputs.map((output) => (
        <div
          key={toToken(output)}
          className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
        >
          <dt>
            <code className="break-all">{toToken(output)}</code>
          </dt>
          <dd className="text-muted-foreground sm:text-right">
            {output.description}
          </dd>
        </div>
      ))}
    </dl>
  </section>
);

import type { SampleField } from "@/features/triggers/lib/sample";

export const SampleFields = ({ fields }: { fields: SampleField[] }) => (
  <dl className="max-h-56 divide-y overflow-y-auto rounded-md border text-xs">
    {fields.map(({ token, example }) => (
      <div
        key={token}
        className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:justify-between sm:gap-4"
      >
        <dt className="shrink-0 sm:max-w-1/2">
          <code className="break-all">{token}</code>
        </dt>
        <dd className="min-w-0 truncate text-muted-foreground">{example}</dd>
      </div>
    ))}
  </dl>
);

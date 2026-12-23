export const SetupHelp = ({
  title,
  steps,
}: {
  title: string;
  steps: readonly string[];
}) => (
  <details className="text-sm text-muted-foreground">
    <summary className="pointer-coarse:py-2 w-fit cursor-pointer rounded-sm outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
      {title}
    </summary>
    <ol className="mt-2 list-decimal space-y-1 pl-5">
      {steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  </details>
);

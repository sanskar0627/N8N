import type { ReactNode } from "react";

export const Term = ({ children }: { children: string }) => (
  <span className="font-medium text-foreground">{children}</span>
);

export const SetupSteps = ({
  isConnected,
  children,
}: {
  isConnected: boolean;
  children: ReactNode;
}) => {
  const steps = (
    <ol className="list-decimal space-y-4 pl-5 text-sm text-muted-foreground marker:text-foreground">
      {children}
    </ol>
  );
  return isConnected ? (
    <details className="text-sm">
      <summary className="pointer-coarse:py-2 w-fit cursor-pointer rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        Show the setup steps
      </summary>
      <div className="mt-3">{steps}</div>
    </details>
  ) : (
    steps
  );
};

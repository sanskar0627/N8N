import { Button } from "@/components/ui/button";

export const LinkProblem = ({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) => (
  <div
    role="alert"
    className="space-y-2 rounded-md border border-destructive/40 p-3 text-sm"
  >
    <p className="text-destructive">{message}</p>
    <Button type="button" size="sm" variant="outline" onClick={onRetry}>
      Try again
    </Button>
  </div>
);

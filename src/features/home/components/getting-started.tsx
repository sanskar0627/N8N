import { ArrowRightIcon, CheckIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { TemplateCards } from "@/features/workflows/components/template-browser";
import type { TemplateSummary } from "@/features/workflows/template-groups";
import { cn } from "@/lib/utils";

type Progress = {
  hasWorkflow: boolean;
  hasRun: boolean;
  hasCredential: boolean;
};

const Step = ({
  number,
  title,
  text,
  isDone,
  isCurrent,
  action,
  children,
}: {
  number: number;
  title: string;
  text: string;
  isDone: boolean;
  isCurrent: boolean;
  action?: ReactNode;
  children?: ReactNode;
}) => (
  <li
    aria-current={isCurrent ? "step" : undefined}
    className="flex gap-3 p-4 sm:gap-4 sm:p-5"
  >
    <span
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium",
        isDone && "border-emerald-600 bg-emerald-600 text-white",
        isCurrent && "border-primary bg-primary text-primary-foreground",
        !isDone && !isCurrent && "text-muted-foreground",
      )}
    >
      {isDone ? <CheckIcon className="size-4 stroke-3" /> : number}
    </span>
    <div className="min-w-0 flex-1 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h3
            className={cn(
              "text-sm leading-7 font-medium",
              isDone && "text-muted-foreground",
            )}
          >
            {title}
            {isDone && <span className="sr-only"> (done)</span>}
          </h3>
          {!isDone && <p className="text-sm text-muted-foreground">{text}</p>}
        </div>
        {!isDone && action}
      </div>
      {children}
    </div>
  </li>
);

export const GettingStarted = ({
  progress: { hasWorkflow, hasRun, hasCredential },
  latestWorkflowId,
  templates,
}: {
  progress: Progress;
  latestWorkflowId?: string;
  templates: readonly TemplateSummary[];
}) => (
  <section aria-labelledby="getting-started" className="space-y-2.5">
    <h2 id="getting-started" className="text-sm font-medium">
      Get started in three steps
    </h2>
    <ol className="divide-y rounded-lg border bg-background">
      <Step
        number={1}
        title="Pick a template"
        text="Start with one that works right away, or look at all of them."
        isDone={hasWorkflow}
        isCurrent={!hasWorkflow}
        action={
          <Button
            size="sm"
            variant="ghost"
            asChild
            className="max-sm:self-start max-sm:-ml-3"
          >
            <Link href="/templates">
              See all templates
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        }
      >
        {!hasWorkflow && <TemplateCards templates={templates} />}
      </Step>
      <Step
        number={2}
        title="Run it"
        text="Open your workflow and press Run. You see what every step did."
        isDone={hasRun}
        isCurrent={hasWorkflow && !hasRun}
        action={
          hasWorkflow &&
          latestWorkflowId && (
            <Button size="sm" asChild className="max-sm:self-start">
              <Link href={`/workflows/${latestWorkflowId}`}>
                Open my workflow
              </Link>
            </Button>
          )
        }
      />
      <Step
        number={3}
        title="Connect a service"
        text="Add AI, Slack, Discord, Telegram or email to do more with it."
        isDone={hasCredential}
        isCurrent={hasWorkflow && hasRun && !hasCredential}
        action={
          <Button
            size="sm"
            variant={hasRun ? "default" : "outline"}
            asChild
            className="max-sm:self-start"
          >
            <Link href="/credentials">Choose a service</Link>
          </Button>
        }
      />
    </ol>
  </section>
);

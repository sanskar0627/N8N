import {
  CheckIcon,
  Loader2Icon,
  type LucideIcon,
  MinusIcon,
  XIcon,
} from "lucide-react";
import { NodeIcon } from "@/features/editor/components/node-icon";
import { BRANCH_LABELS } from "@/features/executions/lib/branches";
import type { NodeRunStatus } from "@/features/executions/lib/run-state";
import { cn } from "@/lib/utils";
import {
  type BoardEdge,
  type BoardStep,
  layOutBoard,
  STEP_SIZE,
} from "../lib/board-layout";

const KEYBOARD_SCROLL = { tabIndex: 0 };

const GLYPH_COLORS: Record<string, string> = {
  cursor: "text-violet-600",
  globe: "text-sky-600",
  schedule: "text-amber-600",
  webhook: "text-pink-600",
  github: "text-slate-900",
  split: "text-emerald-600",
  text: "text-indigo-600",
  wait: "text-orange-600",
  failed: "text-red-600",
};

export const BoardIcon = ({
  icon,
  size,
  isMuted,
}: {
  icon: string;
  size: number;
  isMuted?: boolean;
}) => (
  <NodeIcon
    icon={icon}
    size={size}
    className={isMuted ? "text-slate-300 opacity-70" : GLYPH_COLORS[icon]}
  />
);

export const getMainIcon = (steps: readonly BoardStep[]) =>
  (
    steps.find(({ isTrigger, icon }) => isTrigger && icon !== "cursor") ??
    steps.find(({ icon }) => icon.startsWith("/")) ??
    steps.find(({ isTrigger, icon }) => !isTrigger && icon !== "text") ??
    steps[0]
  )?.icon;

const BADGES: Record<
  NodeRunStatus,
  { icon: LucideIcon; label: string; className: string }
> = {
  loading: {
    icon: Loader2Icon,
    label: "Running",
    className: "animate-spin bg-sky-500",
  },
  success: { icon: CheckIcon, label: "Worked", className: "bg-emerald-500" },
  error: { icon: XIcon, label: "Failed", className: "bg-red-500" },
  skipped: { icon: MinusIcon, label: "Skipped", className: "bg-slate-500" },
};

const RINGS: Record<NodeRunStatus, string> = {
  loading: "ring-3 ring-sky-400/60",
  success: "ring-2 ring-emerald-400/70",
  error: "ring-3 ring-red-400/80",
  skipped: "",
};

const getLineStyle = (
  from: NodeRunStatus | null,
  to: NodeRunStatus | null,
): string => {
  if (to === "loading") return "animate-flow stroke-sky-300";
  if (to === "error") return "stroke-red-400";
  if (from === "success" && to === "success") return "stroke-emerald-400/80";
  if (to === "skipped") return "stroke-slate-600";
  return "stroke-slate-500";
};

const StepBox = ({ step, size }: { step: BoardStep; size: number }) => {
  const badge = step.status && BADGES[step.status];

  return (
    <span className="relative">
      <span
        style={{ width: size, height: size }}
        className={cn(
          "flex items-center justify-center rounded-lg shadow-lg transition-[box-shadow,background-color] duration-200",
          step.isTrigger && "rounded-l-[20px]",
          step.status && RINGS[step.status],
          step.status === "skipped" ? "bg-slate-700" : "bg-white",
        )}
      >
        <BoardIcon
          icon={step.icon}
          size={28}
          isMuted={step.status === "skipped"}
        />
      </span>
      {badge && (
        <span
          className={cn(
            "absolute -top-1.5 -right-1.5 flex size-4.5 items-center justify-center rounded-full text-white",
            badge.className,
          )}
        >
          <badge.icon aria-hidden className="size-3 stroke-3" />
          <span className="sr-only">{badge.label}</span>
        </span>
      )}
    </span>
  );
};

export const BoardDrawing = ({
  name,
  steps,
  edges,
}: {
  name: string;
  steps: readonly BoardStep[];
  edges: readonly BoardEdge[];
}) => {
  const { height, minWidth, maxWidth, columnWidth, places } =
    layOutBoard(steps);
  const stepById = new Map(steps.map((step) => [step.id, step]));

  const lines = edges.flatMap(({ id, source, target, branch }) => {
    const [from, to] = [places.get(source), places.get(target)];
    if (!from || !to) return [];
    const [y1, y2] = [from.y + STEP_SIZE / 2, to.y + STEP_SIZE / 2];
    const middle = (from.x + to.x) / 2;
    return [
      {
        id,
        path: `M${from.x} ${y1}C${middle} ${y1} ${middle} ${y2} ${to.x} ${y2}`,
        style: getLineStyle(
          stepById.get(source)?.status ?? null,
          stepById.get(target)?.status ?? null,
        ),
        branch,
        x: middle,
        y: (y1 + y2) / 2,
      },
    ];
  });

  return (
    <section
      aria-label={`Steps of ${name}`}
      {...KEYBOARD_SCROLL}
      className="flex min-h-0 flex-1 items-center overflow-x-auto bg-[radial-gradient(circle,rgb(148_163_184/0.22)_1px,transparent_1px)] [background-size:20px_20px] mt-4 border-t border-slate-700/70 px-4 py-7 outline-none focus-visible:ring-3 focus-visible:ring-ring/70 focus-visible:ring-inset sm:px-6"
    >
      <div
        className="relative mx-auto w-full"
        style={{ height, minWidth, maxWidth }}
      >
        <svg
          aria-hidden="true"
          viewBox={`0 0 100 ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full fill-none"
        >
          {lines.map(({ id, path, style }) => (
            <path
              key={id}
              d={path}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              className={cn("transition-colors duration-200", style)}
            />
          ))}
        </svg>
        {lines.map(
          ({ id, branch, x, y }) =>
            branch && (
              <span
                key={id}
                aria-hidden
                style={{ left: `${x}%`, top: y }}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-slate-700 px-1.5 py-px text-[11px] font-medium text-slate-100"
              >
                {BRANCH_LABELS[branch]}
              </span>
            ),
        )}
        <ol>
          {steps.map((step) => {
            const place = places.get(step.id);
            return (
              <li
                key={step.id}
                style={{
                  left: `${place?.x}%`,
                  top: place?.y,
                  width: `${columnWidth}%`,
                }}
                className="absolute flex -translate-x-1/2 flex-col items-center gap-2 px-1.5 text-center"
              >
                <StepBox step={step} size={STEP_SIZE} />
                <span className="w-full max-w-40 space-y-0.5 leading-tight">
                  <span
                    title={step.label}
                    className="line-clamp-2 text-xs font-medium text-white"
                  >
                    {step.label}
                  </span>
                  {step.note && (
                    <span
                      title={step.note}
                      className={cn(
                        "block truncate text-[11px] text-slate-300",
                        step.status === "error" && "text-red-300",
                      )}
                    >
                      {step.note}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
};

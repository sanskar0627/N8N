import { NodeIcon } from "@/features/editor/components/node-icon";
import { isTriggerType } from "@/features/editor/lib/node-definitions";
import { COLUMN_GAP, ROW_GAP } from "@/features/editor/lib/placement";
import type { WorkflowTemplate } from "@/features/workflows/templates";
import { cn } from "@/lib/utils";
import { buildDrawing, getStepIcon, nameStep } from "../automations/library";
import { KEYBOARD_SCROLL } from "./page-parts";

const COLUMN = 148;
const NARROWEST_COLUMN = 86;
const ROW = 116;
const BOX = 56;
const LABEL_HEIGHT = 52;

const HINT_HIDDEN_WHEN_IT_FITS: Record<number, string> = {
  3: "@min-[284px]:hidden",
  4: "@min-[370px]:hidden",
  5: "@min-[472px]:hidden",
  6: "@min-[558px]:hidden",
};

export const WorkflowDrawing = ({
  template,
}: {
  template: WorkflowTemplate;
}) => {
  const { nodes, edges } = buildDrawing(template);
  const top = Math.min(...nodes.map(({ position }) => position.y));
  const columns =
    Math.max(...nodes.map(({ position }) => position.x)) / COLUMN_GAP + 1;
  const placed = nodes.map((node, index) => ({
    id: node.id,
    type: node.type,
    name: nameStep(template.steps[index]),
    center: ((node.position.x / COLUMN_GAP + 0.5) / columns) * 100,
    top: ((node.position.y - top) / ROW_GAP) * ROW + 4,
  }));
  const byId = new Map(placed.map((node) => [node.id, node]));
  const height =
    Math.max(...placed.map((node) => node.top)) + BOX + LABEL_HEIGHT;

  const lines = edges.flatMap(({ source, target, sourceHandle }) => {
    const [from, to] = [byId.get(source), byId.get(target)];
    if (!from || !to) return [];
    const [x1, y1] = [from.center, from.top + BOX / 2];
    const [x2, y2] = [to.center, to.top + BOX / 2];
    const middle = (x1 + x2) / 2;
    return [
      {
        key: `${source}-${target}`,
        path: `M${x1} ${y1}C${middle} ${y1} ${middle} ${y2} ${x2} ${y2}`,
        label: { yes: "Yes", no: "No" }[sourceHandle],
        x: middle,
        y: (y1 + y2) / 2,
      },
    ];
  });

  return (
    <div className="@container space-y-2">
      {columns > 2 && (
        <p
          className={cn(
            "text-xs text-muted-foreground",
            HINT_HIDDEN_WHEN_IT_FITS[columns] ?? "@min-[644px]:hidden",
          )}
        >
          Swipe sideways to see all {nodes.length} steps.
        </p>
      )}
      <section
        aria-label="Drawing of the workflow"
        {...(columns > 2 ? KEYBOARD_SCROLL : {})}
        className="overflow-x-auto rounded-lg border bg-canvas p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
      >
        <div
          className="relative mx-auto"
          style={{
            height,
            minWidth: columns * NARROWEST_COLUMN,
            maxWidth: columns * COLUMN,
          }}
        >
          <svg
            aria-hidden="true"
            viewBox={`0 0 100 ${height}`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full fill-none stroke-gray-400"
          >
            {lines.map(({ key, path }) => (
              <path
                key={key}
                d={path}
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {lines.map(
            ({ key, label, x, y }) =>
              label && (
                <span
                  key={key}
                  aria-hidden="true"
                  style={{ left: `${x}%`, top: y }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded border bg-card px-1.5 text-xs font-medium"
                >
                  {label}
                </span>
              ),
          )}
          <ol>
            {placed.map(({ id, type, name, center, top: y }) => (
              <li
                key={id}
                style={{
                  left: `${center}%`,
                  top: y,
                  width: `${100 / columns}%`,
                }}
                className="absolute flex -translate-x-1/2 flex-col items-center gap-1.5 text-center"
              >
                <span
                  style={{ width: BOX, height: BOX }}
                  className={cn(
                    "flex items-center justify-center rounded-md border bg-card shadow-xs",
                    isTriggerType(type) && "rounded-l-[18px]",
                  )}
                >
                  <NodeIcon icon={getStepIcon(template, id).icon} size={24} />
                </span>
                <span className="line-clamp-3 max-w-22 px-1 text-xs leading-tight font-medium">
                  {name}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
};

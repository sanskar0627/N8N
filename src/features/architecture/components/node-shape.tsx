import { cn } from "@/lib/utils";
import { INK, TONES } from "../lib/tones";
import type { NodeSketch, NodeState } from "../types";

const LANE_TOP = 58;
const LANE_COUNT = 5;
const LOGO_SIZE = 24;
const LOGO_GAP = 11;

const STATE_NAMES: Record<NodeState, string> = {
  waiting: "waiting",
  running: "running",
  done: "done",
  skipped: "skipped",
  failed: "failed",
};

const Badge = ({ state, x, y }: { state: NodeState; x: number; y: number }) => {
  if (state === "running") {
    return (
      <g transform={`translate(${x} ${y})`}>
        <circle r={15} fill="#fff" stroke="#e3c04d" strokeWidth={1.5} />
        <path
          className="origin-center animate-spin motion-reduce:animate-none"
          style={{ transformBox: "view-box", transformOrigin: "0 0" }}
          d="M0 -8.5A8.5 8.5 0 0 1 8.5 0"
          fill="none"
          stroke="#8f6400"
          strokeWidth={3}
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (state !== "done" && state !== "failed") return null;
  const isDone = state === "done";
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={15} fill={isDone ? "#22713a" : "#b92525"} />
      <path
        d={isDone ? "M-6 0.5L-1.5 5.5L6.5 -5" : "M-5 -5L5 5M5 -5L-5 5"}
        fill="none"
        stroke="#fff"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
};

const Lanes = ({ node, busy }: { node: NodeSketch; busy: number }) => {
  const height = (node.h - LANE_TOP - 16) / LANE_COUNT;
  return Array.from({ length: busy }, (_, lane) => (
    <rect
      key={`lane-${lane + 1}`}
      className="architecture-lane"
      style={{ animationDelay: `${lane * 170}ms` }}
      x={node.x + 19}
      y={node.y + LANE_TOP + lane * height + 3}
      width={node.w - 38}
      height={height - 14}
      rx={3}
      fill="#e8590c"
    />
  ));
};

const Chips = ({ node, chips }: { node: NodeSketch; chips: string[] }) => {
  let x = node.x + 24;
  return chips.map((chip) => {
    const width = chip.length * 9.6 + 26;
    const left = x;
    x += width + 12;
    return (
      <g key={chip} className="architecture-chip">
        <rect
          x={left}
          y={node.y + 58}
          width={width}
          height={34}
          rx={10}
          fill="#fff"
          stroke={INK}
          strokeWidth={1.3}
        />
        <text
          x={left + width / 2}
          y={node.y + 81}
          textAnchor="middle"
          fontSize={17}
          fill={INK}
        >
          {chip}
        </text>
      </g>
    );
  });
};

const Words = ({ node }: { node: NodeSketch }) => {
  const { x, y, w, h, title, lines = [], logos = [], shape } = node;
  if (shape === "upright") {
    return (
      <text
        transform={`translate(${x + w / 2 + 8} ${y + h / 2}) rotate(-90)`}
        textAnchor="middle"
        fontSize={24}
        fontWeight={600}
        fill={INK}
      >
        {title}
      </text>
    );
  }
  if (shape === "table") {
    return (
      <>
        <text x={x + 18} y={y + 29} fontSize={22} fontWeight={600} fill={INK}>
          {title}
        </text>
        {lines.map((line, index) => (
          <text
            key={line}
            x={x + 18}
            y={y + 70 + index * 27}
            fontSize={18}
            fill="#3d424d"
          >
            {line}
          </text>
        ))}
      </>
    );
  }

  const isTop = shape === "lanes" || node.id === "bag";
  const blockHeight =
    26 + lines.length * 22 + (logos.length > 0 ? LOGO_SIZE + 10 : 0);
  const top = isTop
    ? y + 36
    : y + (h - blockHeight) / 2 + 22 + (shape === "database" ? 12 : 0);
  const logoWidth = logos.length * (LOGO_SIZE + LOGO_GAP) - LOGO_GAP;
  return (
    <>
      <text
        x={node.id === "bag" ? x + 24 : x + w / 2}
        y={top}
        textAnchor={node.id === "bag" ? "start" : "middle"}
        fontSize={24}
        fontWeight={600}
        fill={INK}
      >
        {title}
      </text>
      {lines.map((line, index) => (
        <text
          key={`${line}-${index + 1}`}
          x={x + w / 2}
          y={top + 24 + index * 22}
          textAnchor="middle"
          fontSize={18}
          fill="#3d424d"
        >
          {line}
        </text>
      ))}
      {logos.map((logo, index) => (
        <image
          key={logo}
          href={`/logos/${logo}.svg`}
          x={x + (w - logoWidth) / 2 + index * (LOGO_SIZE + LOGO_GAP)}
          y={top + 12 + lines.length * 22}
          width={LOGO_SIZE}
          height={LOGO_SIZE}
        />
      ))}
    </>
  );
};

export const NodeShape = ({
  node,
  order,
  isLit,
  isSelected,
  state,
  lanes = 0,
  chips,
  onSelect,
}: {
  node: NodeSketch;
  order: number;
  isLit: boolean;
  isSelected: boolean;
  state?: NodeState;
  lanes?: number;
  chips?: string[];
  onSelect: (id: string) => void;
}) => {
  const isQuiet = state === "waiting";
  return (
    <a
      href={`#about-${node.id}`}
      aria-label={`${node.title}${state ? `, ${STATE_NAMES[state]}` : ""}. Read more`}
      className={cn(
        "architecture-node cursor-pointer outline-none transition-opacity duration-300",
        !isLit && "opacity-25 hover:opacity-70 focus-visible:opacity-100",
        state === "skipped" && "opacity-40",
      )}
      onClick={(event) => {
        event.preventDefault();
        onSelect(node.id);
      }}
    >
      <rect x={node.x} y={node.y} width={node.w} height={node.h} fill="#fff" />
      <g
        className="architecture-fill transition-opacity duration-300"
        style={{
          animationDelay: `${300 + order * 55}ms`,
          opacity: isQuiet || state === "skipped" ? 0.15 : 0.62,
        }}
      >
        {node.fill.map(({ d, stroke, width }) => (
          <path key={d} d={d} stroke={stroke} strokeWidth={width} fill="none" />
        ))}
      </g>
      <Lanes node={node} busy={lanes} />
      {node.outline.map(({ d, width }) => (
        <path
          key={d}
          className="architecture-line"
          style={{ animationDelay: `${order * 55}ms` }}
          pathLength={1}
          d={d}
          stroke={isSelected ? TONES[node.tone].line : INK}
          strokeWidth={isSelected ? width + 1.6 : width}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <Words node={node} />
      {chips ? <Chips node={node} chips={chips} /> : null}
      {state === "skipped" ? (
        <text
          x={node.x + node.w / 2}
          y={node.y + node.h + 24}
          textAnchor="middle"
          fontSize={18}
          fontWeight={600}
          fill={INK}
        >
          skipped
        </text>
      ) : null}
      {state ? (
        <Badge state={state} x={node.x + node.w - 4} y={node.y + 4} />
      ) : null}
      <rect
        className="architecture-focus"
        x={node.x - 7}
        y={node.y - 7}
        width={node.w + 14}
        height={node.h + 14}
        rx={20}
        fill="none"
        stroke="#ea580c"
        strokeWidth={3}
      />
    </a>
  );
};

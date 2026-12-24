import { useMemo, useState } from "react";
import { aimCamera } from "../lib/geometry";
import {
  findActive,
  getFocusArea,
  getTripArea,
  isShown,
  numberHops,
} from "../lib/playback";
import { INK } from "../lib/tones";
import type { BoardSketch, Hop, Scene } from "../types";
import { NodeShape } from "./node-shape";
import { Packets } from "./packets";

const NO_HOPS: Hop[] = [];
const CLOSEST = 1.1;
const TRIP_CLOSEST = 0.72;
const TINY = 0.42;
const TRAVEL_PACE = 1.7;

export const BoardView = ({
  board,
  step,
  view,
  follows,
  isStill,
  selected,
  onSelect,
}: {
  board: BoardSketch;
  step: Scene;
  view: { width: number; height: number };
  follows: boolean;
  isStill: boolean;
  selected: string | null;
  onSelect: (id: string) => void;
}) => {
  const hops = step.hops ?? NO_HOPS;
  const active = findActive(board, step);
  const area = follows
    ? getFocusArea(board, step)
    : { x: 0, y: 0, w: board.width, h: board.height };
  const [departed, setDeparted] = useState(0);
  const overview = aimCamera(area, view, CLOSEST);
  const travels =
    follows && !isStill && hops.length > 1 && overview.scale < TINY;
  const trip = travels ? getTripArea(board, hops, departed) : null;
  const camera = trip ? aimCamera(trip, view, TRIP_CLOSEST) : overview;
  const paths = useMemo(
    () => Object.fromEntries(board.edges.map(({ id, path }) => [id, path])),
    [board],
  );
  const middles = useMemo(
    () => Object.fromEntries(board.edges.map(({ id, middle }) => [id, middle])),
    [board],
  );
  const showsLines = active.nodes.length === 0;
  const isGrowing = Boolean(step.shown);
  const restingLine = step.states || isGrowing ? 0.45 : 0.14;
  const numbers = numberHops(hops);
  const hasNumbers = !step.states && numbers.includes(2);
  const ends = new Map(
    board.edges.map(({ id, from, to }) => [id, [from[0], to[0]]]),
  );
  const isDrawn = (edge: string) =>
    ends.get(edge)?.every((id) => isShown(step, id));

  return (
    <svg
      viewBox={`0 0 ${view.width} ${view.height}`}
      role="presentation"
      className="block size-full select-none"
    >
      <g
        className="transition-transform duration-700 ease-[cubic-bezier(0.3,0,0.1,1)] motion-reduce:transition-none"
        style={{
          transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`,
        }}
      >
        <g key={board.id}>
          {board.zones
            .filter(({ id }) => isShown(step, id))
            .map((zone) => (
              <g key={zone.id} className="architecture-fill">
                {zone.outline.map(({ d, stroke, width }) => (
                  <path
                    key={d}
                    d={d}
                    stroke={stroke}
                    strokeWidth={width}
                    strokeDasharray={zone.dashed ? "9 9" : undefined}
                    fill="none"
                  />
                ))}
                {zone.label ? (
                  <text
                    x={zone.x + 26}
                    y={zone.y + 32}
                    fontSize={20}
                    fontWeight={500}
                    fill="#5b626d"
                  >
                    {zone.label}
                  </text>
                ) : null}
              </g>
            ))}
          {board.edges.map(({ id, lines, label, middle, quiet }, index) => {
            const isActive = active.edges.has(id);
            if (!isDrawn(id)) return null;
            return (
              <g
                key={id}
                className="transition-opacity duration-300"
                opacity={
                  isActive ? 1 : quiet ? 0 : showsLines ? 1 : restingLine
                }
              >
                {lines.map(({ d, width }) => (
                  <path
                    key={d}
                    className="architecture-line"
                    style={{
                      animationDelay: `${isGrowing ? 450 : 500 + index * 45}ms`,
                    }}
                    pathLength={1}
                    d={d}
                    stroke={isActive ? "#c2410c" : INK}
                    strokeWidth={isActive ? width + 1.1 : width}
                    strokeLinecap="round"
                    fill="none"
                  />
                ))}
                {label ? (
                  <text
                    x={middle.x}
                    y={middle.y - 12}
                    textAnchor="middle"
                    fontSize={18}
                    fontWeight={600}
                    fill={INK}
                    stroke="#fff"
                    strokeWidth={5}
                    paintOrder="stroke"
                  >
                    {label}
                  </text>
                ) : null}
              </g>
            );
          })}
          {board.nodes
            .filter(({ id }) => isShown(step, id))
            .map((node, index) => (
              <NodeShape
                key={node.id}
                node={node}
                order={isGrowing ? 0 : index}
                isLit={
                  isGrowing || Boolean(step.states) || active.isLit(node.id)
                }
                isSelected={selected === node.id}
                state={
                  step.states && node.id !== "bag"
                    ? (step.states[node.id] ?? "waiting")
                    : undefined
                }
                lanes={node.shape === "lanes" ? step.lanes : undefined}
                chips={node.id === "bag" ? step.chips : undefined}
                onSelect={onSelect}
              />
            ))}
          {hasNumbers
            ? hops.map(({ edge }, index) => {
                const { x, y } = middles[edge];
                return (
                  <g key={edge} transform={`translate(${x} ${y})`}>
                    <circle
                      r={15}
                      fill="#c2410c"
                      stroke="#fff"
                      strokeWidth={3}
                    />
                    <text
                      y={6.5}
                      textAnchor="middle"
                      fontSize={18}
                      fontWeight={700}
                      fill="#fff"
                    >
                      {numbers[index]}
                    </text>
                  </g>
                );
              })
            : null}
          <Packets
            key={`${step.title}-${isStill}`}
            hops={hops}
            paths={paths}
            isStill={isStill}
            pace={travels ? TRAVEL_PACE : 1}
            onDepart={setDeparted}
          />
        </g>
      </g>
    </svg>
  );
};

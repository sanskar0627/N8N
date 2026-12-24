import { useEffect, useRef } from "react";
import { ease, timeHops } from "../lib/playback";
import type { Hop } from "../types";

const LETTER_WIDTH = 8.8;

const Tag = ({ label }: { label: string }) => {
  const width = label.length * LETTER_WIDTH + 22;
  return (
    <g transform={`translate(${-width / 2} -44)`}>
      <rect
        width={width}
        height={28}
        rx={9}
        fill="#fff"
        stroke="#c2410c"
        strokeWidth={1.5}
      />
      <text
        x={width / 2}
        y={19.5}
        textAnchor="middle"
        fontSize={16}
        fontWeight={500}
        fill="#9a3412"
      >
        {label}
      </text>
    </g>
  );
};

export const Packets = ({
  hops,
  paths,
  isStill,
  pace,
  onDepart,
}: {
  hops: Hop[];
  paths: Record<string, string>;
  isStill: boolean;
  pace: number;
  onDepart: (hop: number) => void;
}) => {
  const root = useRef<SVGGElement>(null);

  useEffect(() => {
    const group = root.current;
    if (!group || hops.length === 0) return;
    const lines = [...group.querySelectorAll<SVGPathElement>("path[data-way]")];
    const packets = [...group.querySelectorAll<SVGGElement>("g[data-packet]")];
    const lengths = lines.map((line) => line.getTotalLength());
    const lengthOf = (edge: string) =>
      lengths[hops.findIndex((hop) => hop.edge === edge)] ?? 0;
    const { timed, total } = timeHops(hops, lengthOf, pace);

    const place = (index: number, progress: number, opacity: number) => {
      const packet = packets[index];
      const { back } = timed[index];
      const point = lines[index].getPointAtLength(
        lengths[index] * (back ? 1 - progress : progress),
      );
      packet.setAttribute("transform", `translate(${point.x} ${point.y})`);
      packet.style.opacity = String(opacity);
    };

    if (isStill) {
      for (const index of timed.keys()) place(index, 0.5, 1);
      return;
    }

    let frame = 0;
    let startedAt: number | undefined;
    let departed = -1;
    const draw = (now: number) => {
      startedAt ??= now;
      const time = (now - startedAt) % total;
      const latest = timed.findLastIndex(({ start }) => start <= time);
      if (latest !== departed) {
        departed = latest;
        onDepart(latest);
      }
      for (const [index, { start, end }] of timed.entries()) {
        const progress = (time - start) / (end - start);
        const isVisible = progress >= 0 && progress <= 1.12;
        const fade = Math.min(1, progress * 8, (1.12 - progress) * 8);
        place(
          index,
          ease(Math.min(1, Math.max(0, progress))),
          isVisible ? fade : 0,
        );
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [hops, isStill, onDepart, pace]);

  return (
    <g ref={root} pointerEvents="none">
      {hops.map(({ edge, label, back }) => (
        <g key={`${edge}-${label}-${back}`}>
          <path data-way={edge} d={paths[edge]} fill="none" stroke="none" />
          <g data-packet="" style={{ opacity: 0 }}>
            <circle r={8} fill="#ea580c" stroke="#fff" strokeWidth={2.5} />
            {label ? <Tag label={label} /> : null}
          </g>
        </g>
      ))}
    </g>
  );
};

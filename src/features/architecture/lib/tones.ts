import type { Tone } from "../types";

export const INK = "#20232b";

export const TONES: Record<Tone, { fill: string; line: string }> = {
  blue: { fill: "#a9d4fb", line: "#1864ab" },
  orange: { fill: "#ffc9a8", line: "#b8410d" },
  yellow: { fill: "#ffe58a", line: "#8f6400" },
  green: { fill: "#a9eab8", line: "#22713a" },
  violet: { fill: "#d3c4fd", line: "#5f3dc4" },
  red: { fill: "#fdbcbc", line: "#b92525" },
  grey: { fill: "#d9dde4", line: "#495057" },
};

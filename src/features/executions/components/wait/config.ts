export const WAIT_CONFIG = {
  icon: "wait",
  minSeconds: 1,
  maxSeconds: 50,
  defaultSeconds: 5,
  outputField: "waitedSeconds",
} as const;

export const isWaitSeconds = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= WAIT_CONFIG.minSeconds &&
  value <= WAIT_CONFIG.maxSeconds;

export const describeSeconds = (seconds: unknown) =>
  `${seconds} ${seconds === 1 ? "second" : "seconds"}`;

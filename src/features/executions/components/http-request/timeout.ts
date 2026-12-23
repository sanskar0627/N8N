export const REQUEST_TIMEOUT = {
  minSeconds: 5,
  maxSeconds: 50,
  problem: "Enter a whole number from 5 to 50, or leave it empty",
} as const;

export const isTimeoutSeconds = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= REQUEST_TIMEOUT.minSeconds &&
  value <= REQUEST_TIMEOUT.maxSeconds;

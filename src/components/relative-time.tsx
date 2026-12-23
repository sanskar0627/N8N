"use client";

import { formatDistanceToNow } from "date-fns";
import { createContext, use, useSyncExternalStore } from "react";

const describeDistance = (date: Date) =>
  Math.abs(Date.now() - date.getTime()) < 60_000
    ? "just now"
    : formatDistanceToNow(date, { addSuffix: true });

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let tick = 0;

const subscribeToMinute = (listener: () => void) => {
  listeners.add(listener);
  timer ??= setInterval(() => {
    tick += 1;
    for (const notify of listeners) notify();
  }, 60_000);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
};

const noSubscription = () => () => {};

export const TimeZoneContext = createContext<string | undefined>(undefined);

const useLocalDateTime = (value: Date | string) => {
  const timeZone = use(TimeZoneContext);
  return useSyncExternalStore(
    noSubscription,
    () =>
      new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone,
      }),
    () => "",
  );
};

export const RelativeTime = ({ value }: { value: Date | string }) => {
  useSyncExternalStore(
    subscribeToMinute,
    () => tick,
    () => 0,
  );
  const date = new Date(value);

  return (
    <time
      dateTime={date.toISOString()}
      title={useLocalDateTime(value) || undefined}
      suppressHydrationWarning
    >
      {describeDistance(date)}
    </time>
  );
};

export const LocalDateTime = ({ value }: { value: Date | string }) => (
  <time dateTime={new Date(value).toISOString()}>
    {useLocalDateTime(value) || "\u00a0"}
  </time>
);

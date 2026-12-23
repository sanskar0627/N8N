"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { rememberDeviceTimeZone } from "@/features/account/lib/device-time-zone";

const RUNNING_REFRESH_MS = 4_000;
const IDLE_REFRESH_MS = 60_000;

export const KeepFresh = ({
  isRunning,
  usedTimeZone,
  hasSavedTimeZone,
}: {
  isRunning: boolean;
  usedTimeZone: string;
  hasSavedTimeZone: boolean;
}) => {
  const router = useRouter();

  useEffect(() => {
    if (hasSavedTimeZone) return;
    const timeZone = rememberDeviceTimeZone();
    if (timeZone && timeZone !== usedTimeZone) router.refresh();
  }, [hasSavedTimeZone, usedTimeZone, router]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(
      refresh,
      isRunning ? RUNNING_REFRESH_MS : IDLE_REFRESH_MS,
    );
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isRunning, router]);

  return null;
};

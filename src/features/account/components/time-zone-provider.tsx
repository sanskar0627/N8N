"use client";

import type { ReactNode } from "react";
import { TimeZoneContext } from "@/components/relative-time";
import { useSavedTimeZone } from "../hooks/use-shell";

export const TimeZoneProvider = ({ children }: { children: ReactNode }) => (
  <TimeZoneContext value={useSavedTimeZone()}>{children}</TimeZoneContext>
);

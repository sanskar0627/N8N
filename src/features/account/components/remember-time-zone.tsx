"use client";

import { useEffect } from "react";
import { rememberDeviceTimeZone } from "../lib/device-time-zone";

export const RememberTimeZone = () => {
  useEffect(() => {
    rememberDeviceTimeZone();
  }, []);
  return null;
};

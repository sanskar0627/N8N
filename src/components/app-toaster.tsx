"use client";

import { Toaster } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";

export const AppToaster = () => {
  const isMobile = useIsMobile();

  return (
    <Toaster
      position={isMobile ? "top-center" : "bottom-right"}
      mobileOffset={{ top: 56 }}
    />
  );
};

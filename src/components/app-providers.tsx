"use client";

import { NuqsAdapter } from "nuqs/adapters/next/app";
import { TRPCReactProvider } from "@/trpc/client";
import { AppToaster } from "./app-toaster";

export const AppProviders = ({ children }: { children: React.ReactNode }) => (
  <TRPCReactProvider>
    <NuqsAdapter>
      {children}
      <AppToaster />
    </NuqsAdapter>
  </TRPCReactProvider>
);

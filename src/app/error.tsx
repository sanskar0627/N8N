"use client";

import { RouteError, type RouteErrorProps } from "@/components/route-error";

export default function ErrorPage(props: RouteErrorProps) {
  return (
    <main className="flex min-h-svh flex-col bg-canvas">
      <RouteError {...props} />
    </main>
  );
}

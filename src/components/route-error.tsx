"use client";

import * as Sentry from "@sentry/nextjs";
import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export const RouteError = ({ error, reset }: RouteErrorProps) => {
  const router = useRouter();

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });

  return (
    <MessagePage
      title="Something went wrong"
      description="This page didn't load properly. Trying again usually fixes it."
    >
      <Button onClick={retry}>Try again</Button>
    </MessagePage>
  );
};

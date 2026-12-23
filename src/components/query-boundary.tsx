"use client";

import { QueryErrorResetBoundary } from "@tanstack/react-query";
import type React from "react";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { ErrorView } from "@/components/entity-components";
import { loginPath } from "@/features/auth/lib/return-path";
import { isUnauthorizedError } from "@/hooks/query-errors";

interface QueryBoundaryProps {
  children: React.ReactNode;
  loading: React.ReactNode;
  errorMessage: string;
}

export const QueryBoundary = ({
  children,
  loading,
  errorMessage,
}: QueryBoundaryProps) => (
  <QueryErrorResetBoundary>
    {({ reset }) => (
      <ErrorBoundary
        onReset={reset}
        fallbackRender={({ error, resetErrorBoundary }) =>
          isUnauthorizedError(error) ? (
            <ErrorView
              title="Your session has ended"
              message="Log in again to pick up where you left off."
              actionLabel="Log in"
              onAction={() => {
                const { pathname, search } = window.location;
                window.location.assign(loginPath(`${pathname}${search}`));
              }}
            />
          ) : (
            <ErrorView
              title={errorMessage}
              message="Check your connection and try again."
              actionLabel="Try again"
              onAction={resetErrorBoundary}
            />
          )
        }
      >
        <Suspense fallback={loading}>{children}</Suspense>
      </ErrorBoundary>
    )}
  </QueryErrorResetBoundary>
);

export const QuietBoundary = ({ children }: { children: React.ReactNode }) => (
  <ErrorBoundary fallback={<div className="min-h-8" />}>
    <Suspense fallback={<div className="min-h-8" />}>{children}</Suspense>
  </ErrorBoundary>
);

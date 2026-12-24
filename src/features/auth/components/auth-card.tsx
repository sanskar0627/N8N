import type React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { warmAuthClient } from "@/features/auth/lib/load-auth-client";

interface AuthCardProps {
  title: string;
  description: string;
  error: string | null;
  social: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}

export const AuthCard = ({
  title,
  description,
  error,
  social,
  footer,
  children,
}: AuthCardProps) => (
  <Card onFocusCapture={warmAuthClient} onPointerEnter={warmAuthClient}>
    <CardHeader className="text-center">
      <CardTitle>
        <h1>{title}</h1>
      </CardTitle>
      <CardDescription>{description}</CardDescription>
    </CardHeader>
    <CardContent className="grid gap-6">
      <div role="alert" className="empty:hidden">
        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      {social && (
        <>
          {social}
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or use your email
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      {children}
      <p className="text-center text-sm">{footer}</p>
    </CardContent>
  </Card>
);

import type React from "react";

export const MessagePage = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
    <div className="space-y-1">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
    </div>
    <div className="flex flex-wrap justify-center gap-2">{children}</div>
  </div>
);

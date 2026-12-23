"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton } from "@/features/editor/components/copy-button";

export const CopyField = ({
  label,
  value,
  isSecret = false,
}: {
  label: string;
  value: string | undefined;
  isSecret?: boolean;
}) => {
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          readOnly
          type={isSecret ? "password" : "text"}
          autoComplete="off"
          value={value ?? ""}
          placeholder="Preparing..."
          onClick={(event) => event.currentTarget.select()}
          className="min-w-0 font-mono text-xs"
        />
        <CopyButton text={value ?? ""} label="Copy" disabled={!value} />
      </div>
    </div>
  );
};

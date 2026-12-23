"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { type ComponentProps, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface CopyButtonProps extends ComponentProps<typeof Button> {
  text: string;
  label: string;
}

export const CopyButton = ({ text, label, ...props }: CopyButtonProps) => {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), 1_500);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it yourself");
    }
  };

  return (
    <Button type="button" variant="outline" onClick={copy} {...props}>
      {isCopied ? (
        <CheckIcon
          aria-hidden
          className={props.variant === "default" ? undefined : "text-green-600"}
        />
      ) : (
        <CopyIcon aria-hidden />
      )}
      <span aria-live="polite">{isCopied ? "Copied" : label}</span>
    </Button>
  );
};

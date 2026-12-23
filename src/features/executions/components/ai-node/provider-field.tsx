"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { AI_PROVIDERS, type AiProviderId } from "@/features/ai/providers";
import { cn } from "@/lib/utils";

export const ProviderField = ({
  providers,
  value,
  onChange,
}: {
  providers: readonly AiProviderId[];
  value: AiProviderId;
  onChange: (provider: AiProviderId) => void;
}) => {
  const id = useId();
  if (providers.length < 2) return null;

  return (
    <div className="space-y-2">
      <p id={id} className="text-sm leading-none font-medium">
        Connect through
      </p>
      <RadioGroup
        aria-labelledby={id}
        value={value}
        onValueChange={(next) => onChange(next as AiProviderId)}
        className="grid gap-2 sm:grid-cols-2"
      >
        {providers.map((provider) => {
          const { name, hint } = AI_PROVIDERS[provider];
          return (
            <Label
              key={provider}
              htmlFor={`${id}-${provider}`}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors duration-150 hover:bg-accent/50",
                provider === value && "border-primary bg-accent/40",
              )}
            >
              <RadioGroupItem
                id={`${id}-${provider}`}
                value={provider}
                className="mt-0.5"
              />
              <span className="space-y-1">
                <span className="block">
                  {provider === "OPENROUTER" ? name : `${name} directly`}
                </span>
                <span className="block text-xs leading-snug font-normal text-muted-foreground">
                  {hint}
                </span>
              </span>
            </Label>
          );
        })}
      </RadioGroup>
    </div>
  );
};

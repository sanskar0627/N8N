"use client";

import { CheckIcon, ChevronsUpDownIcon, Loader2Icon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type PickerOption = { id: string; name: string; note?: string };

interface OptionPickerProps {
  label: string;
  placeholder: string;
  options: readonly PickerOption[];
  selectedId: string;
  selectedName?: string;
  isLoading?: boolean;
  isDisabled?: boolean;
  problem?: string;
  footer?: ReactNode;
  onSelect: (option: PickerOption) => void;
}

export const OptionPicker = ({
  label,
  placeholder,
  options,
  selectedId,
  selectedName,
  isLoading = false,
  isDisabled = false,
  problem,
  footer,
  onSelect,
}: OptionPickerProps) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.id === selectedId);
  const shownName = selected?.name ?? (selectedId ? selectedName : "");

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Popover open={open} onOpenChange={setOpen} modal>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-invalid={Boolean(problem)}
            disabled={isDisabled || (isLoading && !shownName)}
            className="w-full justify-between font-normal"
          >
            <span
              className={cn("truncate", !shownName && "text-muted-foreground")}
            >
              {shownName || (isLoading ? "Loading..." : placeholder)}
            </span>
            {isLoading ? (
              <Loader2Icon aria-hidden className="animate-spin" />
            ) : (
              <ChevronsUpDownIcon aria-hidden className="opacity-50" />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) p-0"
        >
          <Command>
            <CommandInput placeholder="Search" aria-label={`Search ${label}`} />
            <CommandList>
              <CommandEmpty>Nothing matches your search.</CommandEmpty>
              <div className="p-1">
                {options.map((option) => (
                  <CommandItem
                    key={option.id}
                    value={`${option.name} ${option.id}`}
                    onSelect={() => {
                      setOpen(false);
                      onSelect(option);
                    }}
                    className="cursor-pointer pointer-coarse:min-h-10"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {option.name}
                    </span>
                    {option.note && (
                      <span className="text-xs text-muted-foreground">
                        {option.note}
                      </span>
                    )}
                    <CheckIcon
                      aria-hidden
                      className={cn(option.id !== selectedId && "invisible")}
                    />
                  </CommandItem>
                ))}
              </div>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {problem && <p className="text-sm text-destructive">{problem}</p>}
      {footer}
    </div>
  );
};

export const PickerLink = ({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="rounded-sm text-sm text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:py-2"
  >
    {children}
  </button>
);

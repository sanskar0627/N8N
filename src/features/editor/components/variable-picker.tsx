"use client";

import { BracesIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { VariableGroup } from "@/features/editor/lib/variables";

interface VariablePickerProps {
  groups: readonly VariableGroup[];
  onInsert: (token: string) => void;
  fieldLabel: string;
  iconOnly?: boolean;
}

export const VariablePicker = ({
  groups,
  onInsert,
  fieldLabel,
  iconOnly = false,
}: VariablePickerProps) => {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size={iconOnly ? "icon" : "xs"}
          aria-label={`Insert data into ${fieldLabel}`}
          className="text-muted-foreground pointer-coarse:h-9"
        >
          <BracesIcon aria-hidden />
          {!iconOnly && "Insert data"}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 max-w-[calc(100vw-2rem)] p-0"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {groups.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">
            No data yet. Connect this step after another one to use what that
            step returns.
          </p>
        ) : (
          <Command>
            <CommandInput placeholder="Search data" aria-label="Search data" />
            <CommandList>
              <CommandEmpty>Nothing matches your search.</CommandEmpty>
              {groups.map((group) => (
                <CommandGroup key={group.nodeId} heading={group.label}>
                  {group.variables.map((variable) => (
                    <CommandItem
                      key={variable.token}
                      value={`${group.nodeId} ${variable.token}`}
                      keywords={[group.label, variable.description]}
                      onSelect={() => {
                        setOpen(false);
                        onInsert(variable.token);
                      }}
                      className="cursor-pointer flex-col items-start gap-0.5"
                    >
                      <code className="text-xs break-all">
                        {variable.token}
                      </code>
                      <span className="text-xs text-muted-foreground">
                        {variable.description}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
};

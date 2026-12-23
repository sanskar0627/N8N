"use client";

import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useMemo, useState } from "react";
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
import { toCurrentTimeZoneName } from "@/features/triggers/lib/time-zone";

export const toZoneLabel = (timeZone: string) => timeZone.replaceAll("_", " ");

export const getBrowserTimeZone = () =>
  toCurrentTimeZoneName(
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  );

export const TimeZoneField = ({
  id,
  value,
  now,
  onChange,
}: {
  id: string;
  value: string;
  now: number;
  onChange: (timeZone: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const zones = useMemo(
    () => [
      ...new Set([
        value,
        getBrowserTimeZone(),
        "UTC",
        ...Intl.supportedValuesOf("timeZone").map(toCurrentTimeZoneName),
      ]),
    ],
    [value],
  );
  const currentTime = new Intl.DateTimeFormat("en-US", {
    timeZone: value,
    hour: "numeric",
    minute: "2-digit",
  }).format(now);

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className="w-full justify-between font-normal"
        >
          <span className="truncate">
            {toZoneLabel(value)}
            <span className="text-muted-foreground">, now {currentTime}</span>
          </span>
          <ChevronsUpDownIcon aria-hidden className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) p-0"
      >
        <Command>
          <CommandInput
            placeholder="Search by city, such as Kolkata"
            aria-label="Search time zones"
          />
          <CommandList>
            <CommandEmpty>No time zone matches.</CommandEmpty>
            <CommandGroup>
              {zones.map((zone) => (
                <CommandItem
                  key={zone}
                  value={toZoneLabel(zone)}
                  onSelect={() => {
                    onChange(zone);
                    setOpen(false);
                  }}
                >
                  {toZoneLabel(zone)}
                  {zone === value && (
                    <CheckIcon aria-hidden className="ml-auto" />
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

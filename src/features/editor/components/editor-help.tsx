"use client";

import { CircleHelpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const BASICS = [
  "A trigger starts the workflow. The steps after it run from left to right.",
  "Press + after a step to add the next one. Click a step to change it.",
  "In a step's settings, Insert data puts an earlier step's result into your text.",
];

const SHORTCUTS: Array<{ label: string; keys: string[] }> = [
  { label: "Save", keys: ["mod", "S"] },
  { label: "Undo", keys: ["mod", "Z"] },
  { label: "Redo", keys: ["mod", "Shift", "Z"] },
  { label: "Duplicate the selected step", keys: ["mod", "D"] },
  { label: "Open the focused step", keys: ["Enter"] },
  { label: "Delete the selection", keys: ["Delete"] },
];

const getModifier = () =>
  /mac|iphone|ipad/i.test(navigator.platform) ? "⌘" : "Ctrl";

const Shortcuts = () => {
  const modifier = getModifier();
  return (
    <dl className="space-y-1.5 max-md:hidden">
      {SHORTCUTS.map(({ label, keys }) => (
        <div key={label} className="flex items-center justify-between gap-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd>
            <KbdGroup>
              {keys.map((key) => (
                <Kbd key={key}>{key === "mod" ? modifier : key}</Kbd>
              ))}
            </KbdGroup>
          </dd>
        </div>
      ))}
    </dl>
  );
};

export const EditorHelp = () => (
  <Popover>
    <PopoverTrigger asChild>
      <Button type="button" size="icon-sm" variant="ghost" aria-label="Help">
        <CircleHelpIcon aria-hidden />
      </Button>
    </PopoverTrigger>
    <PopoverContent
      align="end"
      className="w-80 max-w-[calc(100vw-2rem)] space-y-4 motion-reduce:animate-none!"
    >
      <section className="space-y-2">
        <h2 className="text-sm font-medium">How it works</h2>
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          {BASICS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <Shortcuts />
    </PopoverContent>
  </Popover>
);

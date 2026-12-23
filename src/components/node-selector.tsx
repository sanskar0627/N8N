"use client";

import { CheckIcon } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { NodeIcon } from "@/features/editor/components/node-icon";
import {
  isTriggerType,
  NODE_GROUP_LABELS,
  type NodeGroup,
  nodeDefinitions,
} from "@/features/editor/lib/node-catalog";
import { scoreStep } from "@/features/editor/lib/step-search";
import { BRANCH_LABELS, type Branch } from "@/features/executions/lib/branches";
import { NodeType } from "@/generated/prisma/enums";

interface NodeSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (type: NodeType) => void;
  existingTypes: readonly string[];
  afterLabel?: string;
  branch?: Branch | null;
}

const TRIGGERS_FIRST: NodeGroup[] = [
  "trigger",
  "data",
  "ai",
  "logic",
  "message",
  "app",
];
const ACTIONS_FIRST: NodeGroup[] = [
  "data",
  "ai",
  "logic",
  "message",
  "app",
  "trigger",
];

const getSections = (groups: readonly NodeGroup[]) =>
  groups.flatMap((group) => {
    const steps = nodeDefinitions.filter((step) => step.group === group);
    const apps = steps.filter((step) => step.isApp);
    return [
      {
        heading: NODE_GROUP_LABELS[group],
        steps: steps.filter((step) => !step.isApp),
      },
      { heading: `${NODE_GROUP_LABELS[group]} from other apps`, steps: apps },
    ].filter((section) => section.steps.length > 0);
  });

export const NodeSelector = ({
  open,
  onOpenChange,
  onSelect,
  existingTypes,
  afterLabel,
  branch,
}: NodeSelectorProps) => {
  const hasTrigger = existingTypes.some(isTriggerType);
  const groups = (hasTrigger ? ACTIONS_FIRST : TRIGGERS_FIRST).filter(
    (group) => !(afterLabel && group === "trigger"),
  );

  const title = hasTrigger || afterLabel ? "Add a step" : "Add a trigger";
  const description = afterLabel
    ? branch
      ? `It will run when the answer is ${BRANCH_LABELS[branch]}.`
      : `It will run after ${afterLabel}.`
    : hasTrigger
      ? "Choose what happens next."
      : "Choose what starts this workflow.";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 data-[state=closed]:duration-150 data-[state=open]:duration-200 motion-reduce:animate-none! sm:max-w-md"
      >
        <SheetHeader className="pb-2">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <Command
          filter={scoreStep}
          className="min-h-0 flex-1 rounded-none **:data-[slot=command-input-wrapper]:h-11"
        >
          <CommandInput
            placeholder="Search steps"
            aria-label="Search steps"
            className="text-base sm:text-sm"
          />
          <CommandList className="max-h-none flex-1 px-2 pb-4">
            <CommandEmpty>No steps match your search.</CommandEmpty>
            {getSections(groups).map(({ heading, steps }) => (
              <CommandGroup key={heading} heading={heading}>
                {steps.map((definition) => {
                  const isUsedUp =
                    definition.type === NodeType.MANUAL_TRIGGER &&
                    existingTypes.includes(definition.type);
                  return (
                    <CommandItem
                      key={definition.type}
                      value={definition.label}
                      keywords={[
                        ...definition.keywords,
                        NODE_GROUP_LABELS[definition.group],
                      ]}
                      disabled={isUsedUp}
                      onSelect={() => onSelect(definition.type)}
                      className="cursor-pointer gap-3 px-3 py-2.5"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-card">
                        <NodeIcon icon={definition.icon} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">
                          {definition.label}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {isUsedUp
                            ? "Already in this workflow"
                            : definition.description}
                        </span>
                      </span>
                      {isUsedUp && <CheckIcon aria-hidden />}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </SheetContent>
    </Sheet>
  );
};

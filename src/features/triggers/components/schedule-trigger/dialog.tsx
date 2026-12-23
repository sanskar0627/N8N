"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import {
  type FormEvent,
  type ReactNode,
  use,
  useEffect,
  useId,
  useState,
} from "react";
import { toast } from "sonner";
import { TimeZoneContext } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FREE_SCHEDULE_LIMIT } from "@/config/constants";
import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { SavedStepGate } from "@/features/editor/components/saved-step-gate";
import { TriggerVariables } from "@/features/editor/components/trigger-variables";
import { useEditor } from "@/features/editor/context";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { PausedNotice } from "@/features/triggers/components/paused-notice";
import {
  useIsSchedulePaused,
  useRefreshPausedSchedules,
} from "@/features/triggers/hooks/use-paused-schedules";
import { getNextRuns } from "@/features/triggers/lib/next-run";
import { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";
import { formatOrdinal, formatRun, WEEKDAYS } from "./describe";
import {
  INTERVAL_CHOICES,
  readSchedule,
  type ScheduleInput,
  type ScheduleMode,
  type ScheduleRule,
  scheduleInputSchema,
  scheduleRuleSchema,
  toCron,
} from "./schema";
import {
  getBrowserTimeZone,
  TimeZoneField,
  toZoneLabel,
} from "./time-zone-field";

const PREVIEW_COUNT = 5;
const CLOCK_INTERVAL = 15_000;
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const MODES: { mode: ScheduleMode; label: string }[] = [
  { mode: "minutes", label: "Every few minutes" },
  { mode: "hourly", label: "Every hour" },
  { mode: "daily", label: "Every day" },
  { mode: "weekdays", label: "Monday to Friday" },
  { mode: "weekly", label: "On chosen days of the week" },
  { mode: "monthly", label: "Every month" },
  { mode: "cron", label: "Custom (cron)" },
];

const changeMode = (rule: ScheduleRule, mode: ScheduleMode): ScheduleRule => {
  const time = "time" in rule ? rule.time : "09:00";
  switch (mode) {
    case "minutes":
      return { mode, every: 15 };
    case "hourly":
      return { mode, minute: 0 };
    case "weekly":
      return { mode, time, days: [1] };
    case "monthly":
      return { mode, time, day: 1 };
    case "cron":
      return { mode, cron: toCron(rule).replace("L", "28") };
    default:
      return { mode, time };
  }
};

export const ScheduleTriggerDialog = ({ node, onClose }: StepDialogProps) => {
  const savedTimeZone = use(TimeZoneContext);
  const [initial] = useState<ScheduleInput>(
    () =>
      readSchedule(node.data.schedule) ?? {
        rule: scheduleRuleSchema.safeParse(node.data.suggestedRule).data ?? {
          mode: "daily",
          time: "09:00",
        },
        timezone: savedTimeZone ?? getBrowserTimeZone(),
        active: true,
      },
  );
  const [schedule, setSchedule] = useState<ScheduleInput>(initial);
  const isDirty = JSON.stringify(schedule) !== JSON.stringify(initial);

  return (
    <NodeDialog
      icon="schedule"
      title="Schedule"
      description="Runs this workflow automatically at the times you choose."
      isDirty={isDirty}
      onClose={onClose}
    >
      {(requestClose) => (
        <SavedStepGate nodeId={node.id}>
          <ScheduleForm
            nodeId={node.id}
            schedule={schedule}
            onChange={(changes) =>
              setSchedule((current) => ({ ...current, ...changes }))
            }
            onCancel={requestClose}
            onSaved={onClose}
          />
        </SavedStepGate>
      )}
    </NodeDialog>
  );
};

const useNow = () => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_INTERVAL);
    return () => clearInterval(timer);
  }, []);
  return now;
};

interface ScheduleFormProps {
  nodeId: string;
  schedule: ScheduleInput;
  onChange: (changes: Partial<ScheduleInput>) => void;
  onCancel: () => void;
  onSaved: () => void;
}

const ScheduleForm = ({
  nodeId,
  schedule,
  onChange,
  onCancel,
  onSaved,
}: ScheduleFormProps) => {
  const id = useId();
  const now = useNow();
  const trpc = useTRPC();
  const { workflowId, patchSavedNode } = useEditor();
  const { rule, timezone, active } = schedule;
  const isPaused = useIsSchedulePaused(nodeId) && active;
  const refreshPausedSchedules = useRefreshPausedSchedules();

  const checked = scheduleInputSchema.safeParse(schedule);
  const problem = checked.error?.issues[0]?.message;
  const runs = checked.success
    ? getNextRuns(toCron(rule), timezone, now, PREVIEW_COUNT)
    : [];

  const zoneNote =
    timezone === getBrowserTimeZone() ? "" : ` (${toZoneLabel(timezone)} time)`;

  const saveSchedule = useMutation(
    trpc.triggers.saveSchedule.mutationOptions({
      onSuccess: (saved) => {
        patchSavedNode(nodeId, saved);
        refreshPausedSchedules();
        if (isPaused) {
          toast.success("Schedule saved, still paused");
          onSaved();
          return;
        }
        toast.success(
          active ? "Schedule is on" : "Schedule saved and turned off",
          {
            description:
              active && runs[0]
                ? `First run: ${formatRun(runs[0], timezone, Date.now())}${zoneNote}`
                : undefined,
          },
        );
        onSaved();
      },
    }),
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!checked.success) return;
    saveSchedule.mutate({ workflowId, nodeId, schedule: checked.data });
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col"
    >
      <NodeDialogBody>
        {isPaused && (
          <PausedNotice title="This schedule is paused">
            The free plan runs {FREE_SCHEDULE_LIMIT} schedules at a time. This
            one starts again by itself when you upgrade or turn off another
            schedule.
          </PausedNotice>
        )}
        <div className="flex items-center justify-between gap-4 rounded-md border p-4">
          <div>
            <Label htmlFor={`${id}-active`}>Active</Label>
            <p className="mt-1 text-sm text-muted-foreground">
              {isPaused
                ? "On, but paused for now."
                : active
                  ? "Runs by itself at the times below."
                  : "Off. Nothing runs until you turn this on."}
            </p>
          </div>
          <Switch
            id={`${id}-active`}
            checked={active}
            onCheckedChange={(isOn) => onChange({ active: isOn })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-mode`} label="How often">
            <Select
              value={rule.mode}
              onValueChange={(mode) =>
                onChange({ rule: changeMode(rule, mode as ScheduleMode) })
              }
            >
              <SelectTrigger id={`${id}-mode`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODES.map(({ mode, label }) => (
                  <SelectItem key={mode} value={mode}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <RuleFields
            id={id}
            rule={rule}
            onChange={(next) => onChange({ rule: next })}
          />
        </div>
        {rule.mode === "cron" && (
          <p className="text-sm text-muted-foreground">
            Five parts: minute, hour, day of the month, month, day of the week.
            For example, <code>30 9 * * 1-5</code> is 9:30 on weekdays.
          </p>
        )}

        <Field id={`${id}-zone`} label="Time zone">
          <TimeZoneField
            id={`${id}-zone`}
            value={timezone}
            now={now}
            onChange={(zone) => onChange({ timezone: zone })}
          />
        </Field>

        <section aria-live="polite" className="space-y-2">
          <h3 className="text-sm font-medium">
            {isPaused
              ? "Next runs, once it starts again"
              : active
                ? "Next runs"
                : "Next runs, once turned on"}
            {zoneNote}
          </h3>
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : (
            <ol className="divide-y rounded-md border text-sm">
              {runs.map((run) => (
                <li key={run} className="px-3 py-2">
                  {formatRun(run, timezone, now)}
                </li>
              ))}
            </ol>
          )}
        </section>

        <TriggerVariables type={NodeType.SCHEDULE_TRIGGER} />
        {saveSchedule.error && (
          <p role="alert" className="text-sm text-destructive">
            {saveSchedule.error.message}
          </p>
        )}
      </NodeDialogBody>
      <NodeDialogFooter
        note={
          isPaused
            ? "Your changes are kept while it is paused."
            : active
              ? "It starts running on its own as soon as you save."
              : "Saved without running."
        }
      >
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={!checked.success || saveSchedule.isPending}
        >
          {saveSchedule.isPending && (
            <Loader2Icon aria-hidden className="animate-spin" />
          )}
          {isPaused ? "Save" : active ? "Save and turn on" : "Save, keep off"}
        </Button>
      </NodeDialogFooter>
    </form>
  );
};

const Field = ({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) => (
  <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    {children}
  </div>
);

const RuleFields = ({
  id,
  rule,
  onChange,
}: {
  id: string;
  rule: ScheduleRule;
  onChange: (rule: ScheduleRule) => void;
}) => {
  const timeField = "time" in rule && (
    <Field id={`${id}-time`} label="At">
      <Input
        id={`${id}-time`}
        type="time"
        value={rule.time}
        onChange={(event) => onChange({ ...rule, time: event.target.value })}
      />
    </Field>
  );

  switch (rule.mode) {
    case "minutes":
      return (
        <Field id={`${id}-every`} label="Every">
          <NumberSelect
            id={`${id}-every`}
            value={rule.every}
            options={INTERVAL_CHOICES.map((value) => ({
              value,
              label: `${value} minutes`,
            }))}
            onChange={(every) =>
              onChange({ mode: "minutes", every: every as typeof rule.every })
            }
          />
        </Field>
      );
    case "hourly":
      return (
        <Field id={`${id}-minute`} label="At">
          <NumberSelect
            id={`${id}-minute`}
            value={rule.minute}
            options={Array.from({ length: 12 }, (_, index) => ({
              value: index * 5,
              label: index === 0 ? "On the hour" : `${index * 5} minutes past`,
            }))}
            onChange={(minute) => onChange({ mode: "hourly", minute })}
          />
        </Field>
      );
    case "weekly":
      return (
        <>
          {timeField}
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="mb-2 text-sm font-medium">Days</legend>
            <ToggleGroup
              type="multiple"
              variant="outline"
              spacing={2}
              value={rule.days.map(String)}
              onValueChange={(days) =>
                onChange({ ...rule, days: days.map(Number).sort() })
              }
              className="flex-wrap"
            >
              {WEEK_ORDER.map((day) => (
                <ToggleGroupItem
                  key={day}
                  value={String(day)}
                  aria-label={WEEKDAYS[day]}
                  className="data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {WEEKDAYS[day].slice(0, 3)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </fieldset>
        </>
      );
    case "monthly":
      return (
        <>
          {timeField}
          <Field id={`${id}-day`} label="On the">
            <NumberSelect
              id={`${id}-day`}
              value={rule.day === "last" ? 0 : rule.day}
              options={[
                ...Array.from({ length: 28 }, (_, index) => ({
                  value: index + 1,
                  label: formatOrdinal(index + 1),
                })),
                { value: 0, label: "Last day of the month" },
              ]}
              onChange={(day) => onChange({ ...rule, day: day || "last" })}
            />
          </Field>
        </>
      );
    case "cron":
      return (
        <Field id={`${id}-cron`} label="Cron expression">
          <Input
            id={`${id}-cron`}
            value={rule.cron}
            onChange={(event) =>
              onChange({ mode: "cron", cron: event.target.value })
            }
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
        </Field>
      );
    default:
      return timeField;
  }
};

const NumberSelect = ({
  id,
  value,
  options,
  onChange,
}: {
  id: string;
  value: number;
  options: { value: number; label: string }[];
  onChange: (value: number) => void;
}) => (
  <Select
    value={String(value)}
    onValueChange={(next) => onChange(Number(next))}
  >
    <SelectTrigger id={id} className="w-full">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {options.map((option) => (
        <SelectItem key={option.value} value={String(option.value)}>
          {option.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

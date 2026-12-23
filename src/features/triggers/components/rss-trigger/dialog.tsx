"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { toast } from "sonner";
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
import { FREE_SCHEDULE_LIMIT } from "@/config/constants";
import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { SavedStepGate } from "@/features/editor/components/saved-step-gate";
import { TriggerVariables } from "@/features/editor/components/trigger-variables";
import { useEditor } from "@/features/editor/context";
import { focusFirstProblem } from "@/features/editor/lib/focus-problem";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { PausedNotice } from "@/features/triggers/components/paused-notice";
import {
  useIsSchedulePaused,
  useRefreshPausedSchedules,
} from "@/features/triggers/hooks/use-paused-schedules";
import { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";
import {
  DEFAULT_FEED_INTERVAL,
  FEED_INTERVAL_LABELS,
  FEED_INTERVALS,
  type FeedInterval,
  MAX_ITEMS_PER_CHECK,
  normalizeFeedAddress,
  readFeedCheck,
  readFeedSchedule,
} from "./config";

const PREVIEW_DELAY = 700;

type FeedSettings = {
  address: string;
  interval: FeedInterval;
  active: boolean;
};

export const RssTriggerDialog = ({ node, onClose }: StepDialogProps) => {
  const [initial] = useState<FeedSettings>(() => {
    const schedule = readFeedSchedule(node.data.schedule);
    return {
      address: typeof node.data.feedUrl === "string" ? node.data.feedUrl : "",
      interval: schedule?.interval ?? DEFAULT_FEED_INTERVAL,
      active: schedule?.active ?? true,
    };
  });
  const [settings, setSettings] = useState(initial);
  const isDirty = JSON.stringify(settings) !== JSON.stringify(initial);

  return (
    <NodeDialog
      icon="/logos/rss.svg"
      title="RSS feed"
      description="Runs this workflow once for each new item in a feed."
      isDirty={isDirty}
      onClose={onClose}
    >
      {(requestClose) => (
        <SavedStepGate nodeId={node.id}>
          <FeedForm
            node={node}
            settings={settings}
            onChange={(changes) =>
              setSettings((current) => ({ ...current, ...changes }))
            }
            onCancel={requestClose}
            onSaved={onClose}
          />
        </SavedStepGate>
      )}
    </NodeDialog>
  );
};

interface FeedFormProps {
  node: StepDialogProps["node"];
  settings: FeedSettings;
  onChange: (changes: Partial<FeedSettings>) => void;
  onCancel: () => void;
  onSaved: () => void;
}

const FeedForm = ({
  node,
  settings,
  onChange,
  onCancel,
  onSaved,
}: FeedFormProps) => {
  const id = useId();
  const trpc = useTRPC();
  const { workflowId, patchSavedNode } = useEditor();
  const { address, interval, active } = settings;
  const isPaused = useIsSchedulePaused(node.id) && active;
  const refreshPausedSchedules = useRefreshPausedSchedules();
  const normalized = normalizeFeedAddress(address);
  const [isTouched, setIsTouched] = useState(false);
  const lastCheck = readFeedCheck(node.data.feedCheck);

  const save = useMutation(
    trpc.triggers.saveFeed.mutationOptions({
      onSuccess: (result) => {
        patchSavedNode(node.id, result);
        refreshPausedSchedules();
        toast.success(
          isPaused
            ? "Feed saved, still paused"
            : active
              ? "Watching for new items"
              : "Feed saved and turned off",
        );
        onSaved();
      },
    }),
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setIsTouched(true);
    if (!normalized) {
      focusFirstProblem(event.currentTarget);
      return;
    }
    save.mutate({
      workflowId,
      nodeId: node.id,
      feedUrl: normalized,
      interval,
      active,
    });
  };
  const hasProblem = isTouched && !normalized;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col"
    >
      <NodeDialogBody>
        {isPaused && (
          <PausedNotice title="This feed is paused">
            The free plan runs {FREE_SCHEDULE_LIMIT} schedules and feeds at a
            time. This one starts again by itself when you upgrade or turn off
            another one.
          </PausedNotice>
        )}
        <div className="space-y-2">
          <Label htmlFor={`${id}-address`}>Feed or website address</Label>
          <Input
            id={`${id}-address`}
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={address}
            placeholder="https://example.com/feed"
            onChange={(event) => onChange({ address: event.target.value })}
            onBlur={() => setIsTouched(address.trim() !== "")}
            aria-invalid={hasProblem}
            aria-describedby={`${id}-address-help`}
          />
          <p
            id={`${id}-address-help`}
            className={
              hasProblem
                ? "text-sm text-destructive"
                : "text-sm text-muted-foreground"
            }
          >
            {hasProblem
              ? "Enter a web address, such as https://example.com/feed"
              : "Most blogs, news sites and podcasts have one. If you enter a website, we look for its feed."}
          </p>
        </div>

        {normalized && <FeedPreview key={normalized} address={normalized} />}

        <div className="space-y-2">
          <Label htmlFor={`${id}-interval`}>Check for new items</Label>
          <Select
            value={String(interval)}
            onValueChange={(value) =>
              onChange({ interval: Number(value) as FeedInterval })
            }
          >
            <SelectTrigger id={`${id}-interval`} className="w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FEED_INTERVALS.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {FEED_INTERVAL_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground">
            Only items published from now on run the workflow, up to{" "}
            {MAX_ITEMS_PER_CHECK} per check. If there are more, the rest follow
            at the next check.
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-md border p-4">
          <div>
            <Label htmlFor={`${id}-active`}>Active</Label>
            <p className="mt-1 text-sm text-muted-foreground">
              {isPaused
                ? "On, but paused for now."
                : active
                  ? "Checks the feed by itself."
                  : "Off. Nothing runs until you turn this on."}
            </p>
            {lastCheck && active && (
              <p
                className={
                  lastCheck.problem
                    ? "mt-1 text-sm text-destructive"
                    : "mt-1 text-sm text-muted-foreground"
                }
              >
                Last checked {new Date(lastCheck.checkedAt).toLocaleString()}
                {lastCheck.problem && `: ${lastCheck.problem}`}
              </p>
            )}
          </div>
          <Switch
            id={`${id}-active`}
            checked={active}
            onCheckedChange={(isOn) => onChange({ active: isOn })}
          />
        </div>

        <TriggerVariables type={NodeType.RSS_TRIGGER} />
      </NodeDialogBody>
      <NodeDialogFooter
        error={save.error?.message}
        note={
          isPaused
            ? "Your changes are kept while it is paused."
            : active
              ? "It starts watching as soon as you save."
              : "Saved without running."
        }
      >
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && (
            <Loader2Icon aria-hidden className="animate-spin" />
          )}
          {isPaused ? "Save" : active ? "Save and turn on" : "Save, keep off"}
        </Button>
      </NodeDialogFooter>
    </form>
  );
};

const FeedPreview = ({ address }: { address: string }) => {
  const trpc = useTRPC();
  const { mutate, data, error, isPending } = useMutation(
    trpc.triggers.previewFeed.mutationOptions(),
  );

  useEffect(() => {
    const timer = setTimeout(() => mutate({ feedUrl: address }), PREVIEW_DELAY);
    return () => clearTimeout(timer);
  }, [address, mutate]);

  if (error) {
    return (
      <div
        role="alert"
        className="space-y-2 rounded-md border border-destructive/40 p-3 text-sm"
      >
        <p className="text-destructive">{error.message}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() => mutate({ feedUrl: address })}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!data) {
    return (
      <p
        aria-live="polite"
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <Loader2Icon aria-hidden className="size-4 animate-spin" />
        Reading the feed...
      </p>
    );
  }

  return (
    <section aria-live="polite" className="space-y-2">
      <h3 className="text-sm font-medium">
        Latest in {data.title || "this feed"}
      </h3>
      {data.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          The feed works, but has no items yet.
        </p>
      ) : (
        <ul className="divide-y rounded-md border text-sm">
          {data.items.map(({ key, title, link, date }) => (
            <li
              key={key}
              className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:justify-between sm:gap-4"
            >
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 truncate underline-offset-2 hover:underline"
                >
                  {title || link}
                </a>
              ) : (
                <span className="min-w-0 truncate">{title || "Untitled"}</span>
              )}
              {date && (
                <span className="shrink-0 text-muted-foreground">
                  {new Date(date).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {data.address !== address && (
        <p className="break-all text-xs text-muted-foreground">
          Found the feed at {data.address}
        </p>
      )}
    </section>
  );
};

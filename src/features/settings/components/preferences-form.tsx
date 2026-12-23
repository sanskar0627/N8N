"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useRefreshShell } from "@/features/account/hooks/use-shell";
import {
  getBrowserTimeZone,
  TimeZoneField,
  toZoneLabel,
} from "@/features/triggers/components/schedule-trigger/time-zone-field";
import { useTRPC } from "@/trpc/client";
import { SettingCard } from "./setting-card";

export const PreferencesForm = ({
  savedTimeZone,
}: {
  savedTimeZone: string | null;
}) => {
  const trpc = useTRPC();
  const router = useRouter();
  const refreshShell = useRefreshShell();
  const [timeZone, setTimeZone] = useState(savedTimeZone);
  const [device, setDevice] = useState<{ zone: string; now: number } | null>(
    null,
  );
  const save = useMutation(
    trpc.account.savePreferences.mutationOptions({
      onSuccess: () => {
        toast.success("Saved");
        refreshShell();
        router.refresh();
      },
      onError: (error) => {
        setTimeZone(savedTimeZone);
        toast.error("Couldn't save your time zone", {
          description: error.message,
        });
      },
    }),
  );

  useEffect(() => {
    const update = () =>
      setDevice({ zone: getBrowserTimeZone(), now: Date.now() });
    update();
    const timer = setInterval(update, 30_000);
    return () => clearInterval(timer);
  }, []);

  const choose = (next: string | null) => {
    setTimeZone(next);
    save.mutate({ timeZone: next });
  };

  return (
    <SettingCard
      title="Time zone"
      description="Used for new schedules and for the times you see. Schedules you already made keep their own time zone."
    >
      <div className="max-w-md space-y-4">
        <div className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
          <div>
            <Label htmlFor="device-zone">Use this device's time zone</Label>
            <p className="mt-1 min-h-5 text-sm text-muted-foreground">
              {device && toZoneLabel(device.zone)}
            </p>
          </div>
          <Switch
            id="device-zone"
            checked={timeZone === null}
            disabled={!device || save.isPending}
            onCheckedChange={(isOn) =>
              choose(isOn ? null : (device?.zone ?? "UTC"))
            }
          />
        </div>
        {timeZone !== null && device && (
          <div className="space-y-2">
            <Label htmlFor="time-zone">Always use</Label>
            <TimeZoneField
              id="time-zone"
              value={timeZone}
              now={device.now}
              onChange={choose}
            />
          </div>
        )}
      </div>
    </SettingCard>
  );
};

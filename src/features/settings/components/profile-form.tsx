"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserAvatar } from "@/features/account/components/user-avatar";
import { useRefreshShell } from "@/features/account/hooks/use-shell";
import {
  cleanName,
  getChosenName,
  getNameProblem,
  MAX_NAME_LENGTH,
} from "@/features/account/lib/profile";
import { getAuthErrorMessage } from "@/features/auth/lib/auth-error";
import { authClient } from "@/lib/auth-client";
import { PendingButton } from "./pending-button";
import { Problem, SettingCard } from "./setting-card";

export const ProfileForm = ({
  user,
}: {
  user: { name: string; email: string; image?: string | null };
}) => {
  const router = useRouter();
  const refreshShell = useRefreshShell();
  const savedName = getChosenName(user);
  const [name, setName] = useState(savedName);
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const nameProblem = getNameProblem(name);
    setProblem(nameProblem);
    if (nameProblem) return;

    setIsPending(true);
    const { error } = await authClient
      .updateUser({ name: cleanName(name) })
      .catch(() => ({ error: {} }));
    setIsPending(false);
    if (error) {
      setProblem(getAuthErrorMessage(error));
      return;
    }
    setName(cleanName(name));
    toast.success("Name saved");
    refreshShell();
    router.refresh();
  };

  return (
    <SettingCard title="Your profile">
      <div className="flex items-center gap-4">
        <UserAvatar
          user={{ ...user, name: name || user.name }}
          className="size-14 text-lg"
        />
        <p className="text-sm text-muted-foreground">
          {user.image
            ? "Your picture comes from the account you signed in with."
            : "Your initials stand in, because there is no picture to show."}
        </p>
      </div>
      <form noValidate onSubmit={save} className="max-w-md space-y-4">
        <div className="space-y-2">
          <Label htmlFor="profile-name">Name</Label>
          <Input
            id="profile-name"
            autoComplete="name"
            placeholder="What should we call you?"
            maxLength={MAX_NAME_LENGTH}
            value={name}
            aria-invalid={problem !== null}
            aria-describedby={problem ? "profile-name-problem" : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
          />
          <Problem id="profile-name-problem">{problem}</Problem>
        </div>
        <div className="space-y-2">
          <Label htmlFor="profile-email">Email</Label>
          <Input
            id="profile-email"
            type="email"
            readOnly
            value={user.email}
            aria-describedby="profile-email-note"
            className="bg-muted/60 text-muted-foreground"
          />
          <p id="profile-email-note" className="text-xs text-muted-foreground">
            You sign in with this email. It can't be changed.
          </p>
        </div>
        <PendingButton
          type="submit"
          isPending={isPending}
          disabled={cleanName(name) === savedName}
        >
          Save
        </PendingButton>
      </form>
    </SettingCard>
  );
};

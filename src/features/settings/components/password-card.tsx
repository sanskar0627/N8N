"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { SecretInput } from "@/components/secret-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { getAuthErrorMessage } from "@/features/auth/lib/auth-error";
import { checkSignup } from "@/features/auth/lib/validation";
import { authClient } from "@/lib/auth-client";
import { useTRPC } from "@/trpc/client";
import {
  type Identity,
  isStaleSessionError,
  useConfirmIdentity,
} from "./confirm-identity";
import { PendingButton } from "./pending-button";
import { Problem, SettingCard } from "./setting-card";

type Field = "current" | "next" | "again";

const getPasswordProblem = (
  email: string,
  next: string,
  again: string,
): { field: Field; message: string } | null => {
  const problems = checkSignup({
    email,
    password: next,
    confirmPassword: again,
  });
  const nextProblem = problems.email ?? problems.password;
  if (nextProblem) return { field: "next", message: nextProblem };
  return problems.confirmPassword
    ? { field: "again", message: problems.confirmPassword }
    : null;
};

const EMPTY = { current: "", next: "", again: "" };

export const PasswordCard = ({ identity }: { identity: Identity }) => {
  const { email, hasPassword } = identity;
  const router = useRouter();
  const trpc = useTRPC();
  const { askThen, dialog } = useConfirmIdentity(identity);
  const setPassword = useMutation(trpc.account.setPassword.mutationOptions());
  const [isOpen, setIsOpen] = useState(false);
  const [values, setValues] = useState(EMPTY);
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [problem, setProblem] = useState<{
    field: Field;
    message: string;
  } | null>(null);
  const [isPending, setIsPending] = useState(false);

  const finish = (message: string) => {
    toast.success(message);
    setValues(EMPTY);
    setProblem(null);
    setIsOpen(false);
    router.refresh();
  };

  const change = async () => {
    const { error } = await authClient
      .changePassword({
        currentPassword: values.current,
        newPassword: values.next,
        revokeOtherSessions: signOutOthers,
      })
      .catch(() => ({ error: {} }));
    if (!error) {
      finish(
        signOutOthers
          ? "Password changed. Other devices are signed out."
          : "Password changed",
      );
      return;
    }
    setProblem({
      field: "current",
      message:
        "code" in error && error.code === "INVALID_PASSWORD"
          ? "That isn't your current password. Try again."
          : getAuthErrorMessage(error),
    });
  };

  const create = async () => {
    try {
      await setPassword.mutateAsync({ newPassword: values.next });
      finish("Password set. You can sign in with it now.");
    } catch (error) {
      if (isStaleSessionError(error)) {
        askThen(submit);
        return;
      }
      setProblem({ field: "next", message: (error as Error).message });
    }
  };

  const submit = async () => {
    setIsPending(true);
    await (hasPassword ? change() : create());
    setIsPending(false);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found =
      hasPassword && !values.current
        ? { field: "current" as const, message: "Enter your current password" }
        : getPasswordProblem(email, values.next, values.again);
    setProblem(found);
    if (!found) submit();
  };

  const field = (name: Field, label: string, autoComplete: string) => (
    <div className="space-y-2">
      <Label htmlFor={`password-${name}`}>{label}</Label>
      <SecretInput
        id={`password-${name}`}
        label={label.toLowerCase()}
        autoComplete={autoComplete}
        value={values[name]}
        aria-invalid={problem?.field === name}
        aria-describedby={
          problem?.field === name ? `password-${name}-problem` : undefined
        }
        onChange={(event) => {
          setValues({ ...values, [name]: event.target.value });
          setProblem(null);
        }}
      />
      {problem?.field === name && (
        <Problem id={`password-${name}-problem`}>{problem.message}</Problem>
      )}
    </div>
  );

  return (
    <SettingCard
      title="Password"
      description={
        hasPassword
          ? `Sign in with ${email} and your password.`
          : "You don't have a password yet. Set one to also sign in with your email."
      }
      action={
        !isOpen && (
          <Button variant="outline" size="sm" onClick={() => setIsOpen(true)}>
            {hasPassword ? "Change password" : "Set a password"}
          </Button>
        )
      }
    >
      {isOpen && (
        <form noValidate onSubmit={handleSubmit} className="max-w-md space-y-4">
          <input
            type="email"
            name="email"
            autoComplete="username"
            value={email}
            readOnly
            hidden
          />
          {hasPassword &&
            field("current", "Current password", "current-password")}
          {field("next", "New password", "new-password")}
          {field("again", "New password again", "new-password")}
          {hasPassword && (
            <Label className="flex items-center gap-2.5 font-normal">
              <Checkbox
                checked={signOutOthers}
                onCheckedChange={(checked) =>
                  setSignOutOthers(checked === true)
                }
              />
              Sign out all other devices
            </Label>
          )}
          <div className="flex gap-2">
            <PendingButton type="submit" isPending={isPending}>
              {hasPassword ? "Change password" : "Set password"}
            </PendingButton>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isPending}
              onClick={() => {
                setIsOpen(false);
                setValues(EMPTY);
                setProblem(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
      {dialog}
    </SettingCard>
  );
};

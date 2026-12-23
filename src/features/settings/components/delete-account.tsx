"use client";

import { TriangleAlertIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { SecretInput } from "@/components/secret-input";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAuthErrorMessage } from "@/features/auth/lib/auth-error";
import { useBillingPortal } from "@/features/subscriptions/hooks/use-billing";
import { useHasActiveSubscription } from "@/features/subscriptions/hooks/use-subscription";
import { authClient } from "@/lib/auth-client";
import {
  type Identity,
  isStaleSessionError,
  useConfirmIdentity,
} from "./confirm-identity";
import { PendingButton } from "./pending-button";
import { Problem, SettingCard } from "./setting-card";

const CONFIRMATION = "delete";

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export const DeleteAccount = ({
  identity,
  workflowCount,
  credentialCount,
}: {
  identity: Identity;
  workflowCount: number;
  credentialCount: number;
}) => {
  const { hasPassword } = identity;
  const { hasActiveSubscription, subscription, isFreePlan, hasIncludedPro } =
    useHasActiveSubscription();
  const portal = useBillingPortal();
  const { askThen, dialog } = useConfirmIdentity(identity);
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [acceptsPlan, setAcceptsPlan] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const isPaying =
    hasActiveSubscription && subscription?.cancelAtPeriodEnd !== true;
  const isPlanUnknown =
    !hasActiveSubscription && !isFreePlan && !hasIncludedPro;
  const needsPlanConfirmation = isPaying || isPlanUnknown;
  const isReady =
    typed.trim().toLowerCase() === CONFIRMATION &&
    (!hasPassword || password !== "") &&
    (!needsPlanConfirmation || acceptsPlan);

  const reset = () => {
    setIsOpen(false);
    setTyped("");
    setPassword("");
    setAcceptsPlan(false);
    setProblem(null);
  };

  const remove = async () => {
    setIsPending(true);
    const { error } = await authClient
      .deleteUser(hasPassword ? { password } : {})
      .catch(() => ({ error: {} }));
    if (!error) {
      window.location.assign("/login?deleted=1");
      return;
    }
    setIsPending(false);
    if (isStaleSessionError(error)) {
      setIsOpen(false);
      askThen(() => {
        setIsOpen(true);
        remove();
      });
      return;
    }
    setProblem(
      "code" in error && error.code === "INVALID_PASSWORD"
        ? "That password isn't right. Try again."
        : getAuthErrorMessage(error),
    );
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isReady && !isPending) remove();
  };

  return (
    <SettingCard
      isDanger
      title="Delete account"
      description="Removes your account and everything in it, for good."
      action={
        <Button variant="destructive" size="sm" onClick={() => setIsOpen(true)}>
          Delete my account
        </Button>
      }
    >
      <AlertDialog
        open={isOpen}
        onOpenChange={(open) => !open && !isPending && reset()}
      >
        <AlertDialogContent className="max-h-[90dvh] overflow-y-auto motion-reduce:animate-none!">
          <form noValidate onSubmit={handleSubmit} className="space-y-5">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                This deletes {plural(workflowCount, "workflow")},{" "}
                {plural(credentialCount, "saved credential")}, every past run,
                your profile and every way to sign in. Links and schedules stop
                working at once. This can't be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {needsPlanConfirmation && (
              <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="flex gap-2.5">
                  <TriangleAlertIcon
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-amber-600"
                  />
                  <span>
                    {isPaying
                      ? "You have an active Pro plan. Deleting your account does not cancel it, so you would keep paying. Cancel it first."
                      : "We couldn't check if you have a paid plan. If you do, deleting your account does not cancel it."}
                  </span>
                </p>
                <PendingButton
                  type="button"
                  variant="outline"
                  isPending={portal.isPending}
                  onClick={() => portal.mutate()}
                >
                  Manage billing
                </PendingButton>
                <Label className="flex items-start gap-2.5 leading-5 font-normal">
                  <Checkbox
                    checked={acceptsPlan}
                    onCheckedChange={(checked) =>
                      setAcceptsPlan(checked === true)
                    }
                    className="mt-0.5 bg-background"
                  />
                  I understand a paid plan is not cancelled
                </Label>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="delete-confirmation">
                Type "{CONFIRMATION}" to confirm
              </Label>
              <Input
                id="delete-confirmation"
                autoComplete="off"
                autoCapitalize="none"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
              />
            </div>
            {hasPassword && (
              <div className="space-y-2">
                <Label htmlFor="delete-password">Your password</Label>
                <SecretInput
                  id="delete-password"
                  autoComplete="current-password"
                  value={password}
                  aria-invalid={problem !== null}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setProblem(null);
                  }}
                />
              </div>
            )}
            <Problem>{problem}</Problem>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isPending}>
                Keep my account
              </AlertDialogCancel>
              <PendingButton
                type="submit"
                size="default"
                variant="destructive"
                isPending={isPending}
                disabled={!isReady}
              >
                Delete for good
              </PendingButton>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
      {dialog}
    </SettingCard>
  );
};

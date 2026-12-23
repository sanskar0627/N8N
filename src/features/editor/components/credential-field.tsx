"use client";

import { PlusIcon } from "lucide-react";
import { type SyntheticEvent, useEffect, useState } from "react";
import type { UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AddCredentialDialog } from "@/features/credentials/components/add-credential-dialog";
import { useCredentialsByType } from "@/features/credentials/hooks/use-credentials";
import type { PublicCredential } from "@/features/credentials/types";
import type { CredentialType } from "@/generated/prisma/enums";

type FormWithCredential = { credentialId: string };

export type CredentialForm = UseFormReturn<FormWithCredential>;

const stopPropagation = (event: SyntheticEvent) => event.stopPropagation();

const keepEventsOutOfStepForm = {
  onSubmit: stopPropagation,
  onKeyDown: stopPropagation,
};

interface CredentialFieldProps {
  form: CredentialForm;
  label: string;
  type: CredentialType;
  description?: string;
  hasStoredSecret: boolean;
}

export const CredentialField = ({
  form,
  label,
  type,
  description,
  hasStoredSecret,
}: CredentialFieldProps) => {
  const [isAdding, setIsAdding] = useState(false);
  const [created, setCreated] = useState<PublicCredential[]>([]);
  const query = useCredentialsByType(type);
  const options = [
    ...(query.data ?? []),
    ...created.filter(
      (credential) => !query.data?.some((other) => other.id === credential.id),
    ),
  ];
  const value = form.watch("credentialId");
  const [wasRemoved, setWasRemoved] = useState(false);
  const isUnknown =
    Boolean(value) &&
    query.isSuccess &&
    !options.some((credential) => credential.id === value);
  const firstId = query.data?.[0]?.id;

  useEffect(() => {
    if (!isUnknown) return;
    setWasRemoved(true);
    form.setValue("credentialId", "");
  }, [form, isUnknown]);

  useEffect(() => {
    if (hasStoredSecret || wasRemoved || isUnknown || !firstId) return;
    const timer = setTimeout(() => {
      if (form.getValues("credentialId")) return;
      form.resetField("credentialId", { defaultValue: firstId });
    });
    return () => clearTimeout(timer);
  }, [firstId, form, hasStoredSecret, isUnknown, wasRemoved]);

  const isEmpty = query.isSuccess && options.length === 0;

  return (
    <>
      <FormField
        control={form.control}
        name="credentialId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{label}</FormLabel>
            <div className="flex gap-2">
              {!isEmpty && (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={query.isLoading}
                >
                  <FormControl>
                    <SelectTrigger className="w-full min-w-0">
                      <SelectValue
                        placeholder={
                          query.isLoading
                            ? "Loading credentials..."
                            : hasStoredSecret
                              ? "Using the key saved on this step"
                              : "Select a credential"
                        }
                      />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {options.map((credential) => (
                      <SelectItem key={credential.id} value={credential.id}>
                        {credential.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAdding(true)}
                className={isEmpty ? "w-full" : undefined}
              >
                <PlusIcon aria-hidden />
                {isEmpty ? `Add ${label}` : "New"}
              </Button>
            </div>
            {wasRemoved && !value && (
              <p className="text-sm text-destructive">
                The credential this step used is gone. Pick another one.
              </p>
            )}
            {query.isError && (
              <p className="text-sm text-destructive">
                Couldn&apos;t load your credentials.{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={() => query.refetch()}
                >
                  Try again
                </button>
              </p>
            )}
            {hasStoredSecret && !value && (
              <FormDescription>
                This step has its own saved key. Pick a credential only if you
                want to replace it.
              </FormDescription>
            )}
            {description && <FormDescription>{description}</FormDescription>}
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="contents" {...keepEventsOutOfStepForm}>
        <AddCredentialDialog
          open={isAdding}
          onOpenChange={setIsAdding}
          type={type}
          onCreated={(credential) => {
            setCreated((current) => [...current, credential]);
            form.setValue("credentialId", credential.id, {
              shouldDirty: true,
              shouldValidate: true,
            });
          }}
        />
      </div>
    </>
  );
};

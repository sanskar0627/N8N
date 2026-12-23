"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLinkIcon, Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { SecretInput } from "@/components/secret-input";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CREDENTIAL_CONFIG,
  CREDENTIAL_TYPES,
} from "@/features/credentials/config";
import {
  credentialFormSchema,
  credentialUpdateFormSchema,
} from "@/features/credentials/schema";
import type { PublicCredential } from "@/features/credentials/types";
import type { CredentialType } from "@/generated/prisma/enums";
import {
  useCreateCredential,
  useCredentialsByType,
  useUpdateCredential,
} from "../hooks/use-credentials";
import { suggestCredentialName } from "../lib/suggest-name";
import { getSecretHelp } from "./secret-help";

type CredentialFormValues = z.infer<typeof credentialUpdateFormSchema>;

interface CredentialFormProps {
  initialData?: PublicCredential;
  defaultType?: CredentialType;
  compact?: boolean;
  onSuccess?: (credential: PublicCredential) => void;
  onCancel?: () => void;
}

const SecretHelp = ({ type }: { type: CredentialType }) => {
  const { steps, linkLabel, url } = getSecretHelp(type);

  return (
    <div className="space-y-1.5 rounded-md bg-muted/60 p-3 text-sm">
      <p className="font-medium">Where do I find this?</p>
      <p className="text-muted-foreground">{steps}</p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {linkLabel}
        <ExternalLinkIcon aria-hidden className="size-3.5" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </div>
  );
};

export const CredentialForm = ({
  initialData,
  defaultType,
  compact = false,
  onSuccess,
  onCancel,
}: CredentialFormProps) => {
  const router = useRouter();
  const createCredential = useCreateCredential();
  const updateCredential = useUpdateCredential();
  const isEditing = Boolean(initialData);
  const isBusy = useRef(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const isPending =
    createCredential.isPending || updateCredential.isPending || isLeaving;
  const initialType = initialData?.type ?? defaultType ?? CREDENTIAL_TYPES[0];
  const form = useForm<CredentialFormValues>({
    resolver: zodResolver(
      isEditing ? credentialUpdateFormSchema : credentialFormSchema,
    ),
    defaultValues: {
      name: initialData?.name ?? CREDENTIAL_CONFIG[initialType].label,
      type: initialType,
      value: "",
    },
  });
  const { dirtyFields } = form.formState;
  const selectedType = form.watch("type");
  const selectedConfig = CREDENTIAL_CONFIG[selectedType];

  const { data: sameService } = useCredentialsByType(selectedType, !isEditing);
  const hasOwnName = isEditing || Boolean(dirtyFields.name);

  useEffect(() => {
    if (hasOwnName) return;
    form.resetField("name", {
      defaultValue: suggestCredentialName(
        selectedConfig.label,
        sameService?.map(({ name }) => name) ?? [],
      ),
    });
  }, [form, hasOwnName, sameService, selectedConfig.label]);

  const handleSuccess = (credential: PublicCredential) => {
    onSuccess?.(credential);
    if (!compact) {
      setIsLeaving(true);
      router.push("/credentials");
    }
  };

  const handleError = () => {
    isBusy.current = false;
  };

  const handleSubmit = (values: CredentialFormValues) => {
    if (isBusy.current) return;
    isBusy.current = true;

    if (initialData) {
      updateCredential.mutate(
        {
          id: initialData.id,
          name: values.name,
          value: values.value,
        },
        { onSuccess: handleSuccess, onError: handleError },
      );
      return;
    }

    createCredential.mutate(values, {
      onSuccess: handleSuccess,
      onError: handleError,
    });
  };

  const onSubmit = (event: React.FormEvent) => {
    event.stopPropagation();
    form.handleSubmit(handleSubmit)(event);
  };

  return (
    <Form {...form}>
      <form
        method="post"
        onSubmit={onSubmit}
        autoComplete="off"
        className="space-y-6"
      >
        {!defaultType && (
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Service</FormLabel>
                <Select
                  value={field.value}
                  onValueChange={(type) => {
                    field.onChange(type);
                    form.clearErrors("value");
                  }}
                  disabled={isEditing}
                >
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a service" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {CREDENTIAL_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {CREDENTIAL_CONFIG[type].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormDescription>{selectedConfig.description}</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="value"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{getSecretHelp(selectedType).label}</FormLabel>
              <FormControl>
                <SecretInput
                  label="value"
                  autoComplete="new-password"
                  data-1p-ignore
                  data-lpignore="true"
                  placeholder={
                    isEditing
                      ? "Leave blank to keep the saved one"
                      : selectedConfig.placeholder
                  }
                  {...field}
                />
              </FormControl>
              <FormDescription>
                Encrypted when saved and never shown again.
              </FormDescription>
              <FormMessage />
              <SecretHelp type={selectedType} />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input
                  placeholder={selectedConfig.label}
                  autoComplete="off"
                  {...field}
                />
              </FormControl>
              <FormDescription>
                Only you see this. Change it if you have more than one.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel ?? (() => router.push("/credentials"))}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2Icon className="size-4 animate-spin" />}
            {isEditing ? "Save changes" : "Connect"}
          </Button>
        </div>
      </form>
    </Form>
  );
};

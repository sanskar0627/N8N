"use client";

import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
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
import { getAuthErrorMessage } from "@/features/auth/lib/auth-error";
import { loadAuthClient } from "@/features/auth/lib/load-auth-client";
import { loginPath } from "@/features/auth/lib/return-path";
import {
  checkSignup,
  resolveWith,
  type SignupValues,
} from "@/features/auth/lib/validation";
import { AuthCard } from "./auth-card";
import { SocialButtons, type SocialProviders } from "./social-buttons";

interface SignupFormProps {
  returnTo: string;
  providers: SocialProviders;
}

export function SignupForm({ returnTo, providers }: SignupFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);
  const form = useForm<SignupValues>({
    resolver: resolveWith(checkSignup),
    defaultValues: { email: "", password: "", confirmPassword: "" },
  });
  const isPending = form.formState.isSubmitting || isDone;

  const onSubmit = async ({ email, password }: SignupValues) => {
    setError(null);
    const result = await loadAuthClient()
      .then((client) => client.signUp.email({ name: email, email, password }))
      .catch(() => ({ error: {} }));

    if (result.error) {
      setError(getAuthErrorMessage(result.error));
      return;
    }

    setIsDone(true);
    window.location.assign(returnTo);
  };

  return (
    <AuthCard
      title="Create your account"
      description="Start building workflows for free"
      error={error}
      social={
        (providers.google || providers.github) && (
          <SocialButtons
            providers={providers}
            disabled={isPending}
            returnTo={returnTo}
            errorPath={loginPath(returnTo)}
            onError={setError}
          />
        )
      }
      footer={
        <>
          Already have an account?{" "}
          <Link
            href={loginPath(returnTo)}
            className="font-medium underline underline-offset-4"
          >
            Log in
          </Link>
        </>
      }
    >
      <Form {...form}>
        <form
          method="post"
          noValidate
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid gap-5"
        >
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field, fieldState }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <SecretInput autoComplete="new-password" {...field} />
                </FormControl>
                {!fieldState.error && (
                  <FormDescription>At least 8 characters</FormDescription>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="confirmPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Confirm password</FormLabel>
                <FormControl>
                  <SecretInput
                    label="confirmed password"
                    autoComplete="new-password"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending && <Loader2Icon className="size-4 animate-spin" />}
            {isPending ? "Creating account..." : "Sign up"}
          </Button>
        </form>
      </Form>
    </AuthCard>
  );
}

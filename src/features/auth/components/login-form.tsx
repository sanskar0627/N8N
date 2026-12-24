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
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  getAuthErrorMessage,
  getOAuthErrorMessage,
} from "@/features/auth/lib/auth-error";
import { loadAuthClient } from "@/features/auth/lib/load-auth-client";
import { loginPath, signupPath } from "@/features/auth/lib/return-path";
import {
  checkLogin,
  type LoginValues,
  resolveWith,
} from "@/features/auth/lib/validation";
import { AuthCard } from "./auth-card";
import { SocialButtons, type SocialProviders } from "./social-buttons";

interface LoginFormProps {
  returnTo: string;
  oauthError?: string;
  isDeleted?: boolean;
  providers: SocialProviders;
}

export function LoginForm({
  returnTo,
  oauthError,
  isDeleted,
  providers,
}: LoginFormProps) {
  const [error, setError] = useState(() => getOAuthErrorMessage(oauthError));
  const [isDone, setIsDone] = useState(false);
  const form = useForm<LoginValues>({
    resolver: resolveWith(checkLogin),
    defaultValues: { email: "", password: "" },
  });
  const isPending = form.formState.isSubmitting || isDone;

  const onSubmit = async (values: LoginValues) => {
    setError(null);
    const result = await loadAuthClient()
      .then((client) => client.signIn.email(values))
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
      title={isDeleted ? "Your account is deleted" : "Welcome back"}
      description={
        isDeleted
          ? "Everything in it is gone. You can sign up again any time."
          : "Log in to continue"
      }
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
          Don't have an account?{" "}
          <Link
            href={signupPath(returnTo)}
            className="font-medium underline underline-offset-4"
          >
            Sign up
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
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <SecretInput autoComplete="current-password" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending && <Loader2Icon className="size-4 animate-spin" />}
            {isPending ? "Logging in..." : "Log in"}
          </Button>
        </form>
      </Form>
    </AuthCard>
  );
}

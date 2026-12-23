import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSafeReturnPath } from "@/features/auth/lib/return-path";
import { redirectIfSignedIn } from "@/features/auth/server/session";
import { getSocialProviders } from "@/features/auth/server/social-providers";

export const metadata: Metadata = {
  title: "Log in",
  description:
    "Sign in to M9M to build and manage your automated workflows. Connect AI models, APIs, and services visually.",
  alternates: {
    canonical: "/login",
  },
  openGraph: {
    title: "Log in | M9M",
    description: "Sign in to your M9M workflow automation dashboard.",
    url: "/login",
  },
};

interface PageProps {
  searchParams: Promise<{ next?: string; error?: string; deleted?: string }>;
}

const Page = async ({ searchParams }: PageProps) => {
  const { next, error, deleted } = await searchParams;
  await redirectIfSignedIn(next);
  return (
    <LoginForm
      returnTo={getSafeReturnPath(next)}
      oauthError={error}
      isDeleted={deleted === "1"}
      providers={getSocialProviders()}
    />
  );
};

export default Page;

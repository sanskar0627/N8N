import type { Metadata } from "next";
import { SignupForm } from "@/features/auth/components/signup-form";
import { getSafeReturnPath } from "@/features/auth/lib/return-path";
import { redirectIfSignedIn } from "@/features/auth/server/session";
import { getSocialProviders } from "@/features/auth/server/social-providers";

export const metadata: Metadata = {
  title: "Sign up",
  description:
    "Create your free M9M account and start building powerful automated workflows in minutes. No credit card required.",
  alternates: {
    canonical: "/signup",
  },
  openGraph: {
    title: "Sign up | M9M",
    description:
      "Create your free account and start automating workflows with AI-powered nodes.",
    url: "/signup",
  },
};

interface PageProps {
  searchParams: Promise<{ next?: string }>;
}

const Page = async ({ searchParams }: PageProps) => {
  const { next } = await searchParams;
  await redirectIfSignedIn(next);
  return (
    <SignupForm
      returnTo={getSafeReturnPath(next)}
      providers={getSocialProviders()}
    />
  );
};

export default Page;

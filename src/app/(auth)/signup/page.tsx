import { pageMetadata } from "@/components/seo/page-metadata";
import {
  FREE_RUN_HISTORY_DAYS,
  FREE_SCHEDULE_LIMIT,
  FREE_WORKFLOW_LIMIT,
} from "@/config/constants";
import { SignupForm } from "@/features/auth/components/signup-form";
import { getSafeReturnPath } from "@/features/auth/lib/return-path";
import { redirectIfSignedIn } from "@/features/auth/server/session";
import { getSocialProviders } from "@/features/auth/server/social-providers";

export const metadata = pageMetadata({
  title: "Sign up for M9M | Free visual workflow automation",
  description: `Create a free M9M account and start from a ready-made template. The free plan has ${FREE_WORKFLOW_LIMIT} workflows, ${FREE_SCHEDULE_LIMIT} active schedules and ${FREE_RUN_HISTORY_DAYS} days of run history.`,
  path: "/signup",
});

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

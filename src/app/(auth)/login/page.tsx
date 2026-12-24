import { pageMetadata } from "@/components/seo/page-metadata";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSafeReturnPath } from "@/features/auth/lib/return-path";
import { redirectIfSignedIn } from "@/features/auth/server/session";
import { getSocialProviders } from "@/features/auth/server/social-providers";

export const metadata = pageMetadata({
  title: "Log in to M9M | Visual workflow automation",
  description:
    "Log in to M9M to draw workflows, connect AI models and apps, run them on a schedule or when something happens, and see the result of every step.",
  path: "/login",
});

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

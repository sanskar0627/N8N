import type { Metadata } from "next";
import { getSavedPreferences } from "@/features/account/server/shell";
import { requireSession } from "@/features/auth/server/session";
import { PreferencesForm } from "@/features/settings/components/preferences-form";

export const metadata: Metadata = { title: "Preferences" };

const Page = async () => {
  const { user } = await requireSession("/settings/preferences");
  const { timeZone } = await getSavedPreferences(user.id);
  return <PreferencesForm savedTimeZone={timeZone} />;
};

export default Page;

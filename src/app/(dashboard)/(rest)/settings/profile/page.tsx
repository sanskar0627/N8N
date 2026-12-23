import type { Metadata } from "next";
import { requireSession } from "@/features/auth/server/session";
import { ProfileForm } from "@/features/settings/components/profile-form";

export const metadata: Metadata = { title: "Profile" };

const Page = async () => {
  const { user } = await requireSession("/settings/profile");
  const { name, email, image } = user;
  return <ProfileForm user={{ name, email, image }} />;
};

export default Page;

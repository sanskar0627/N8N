import type { Metadata } from "next";
import { requireSession } from "@/features/auth/server/session";
import { DeleteAccount } from "@/features/settings/components/delete-account";
import { DownloadCard } from "@/features/settings/components/download-card";
import { getIdentity } from "@/features/settings/server/identity";
import prisma from "@/lib/db";

export const metadata: Metadata = { title: "Data" };

const Page = async () => {
  const { user, session } = await requireSession("/settings/data");
  const [{ identity }, workflowCount, credentialCount] = await Promise.all([
    getIdentity(user.email, session.id),
    prisma.workflow.count({ where: { userId: user.id } }),
    prisma.credential.count({ where: { userId: user.id } }),
  ]);

  return (
    <>
      <DownloadCard workflowCount={workflowCount} />
      <DeleteAccount
        identity={identity}
        workflowCount={workflowCount}
        credentialCount={credentialCount}
      />
    </>
  );
};

export default Page;

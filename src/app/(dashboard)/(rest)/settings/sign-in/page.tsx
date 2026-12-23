import type { Metadata } from "next";
import { listDevices } from "@/features/account/server/sessions";
import { requireSession } from "@/features/auth/server/session";
import { ConnectedAccounts } from "@/features/settings/components/connected-accounts";
import { Devices } from "@/features/settings/components/devices";
import { PasswordCard } from "@/features/settings/components/password-card";
import { getLinkErrorMessage } from "@/features/settings/link-errors";
import { getIdentity } from "@/features/settings/server/identity";

export const metadata: Metadata = { title: "Sign-in" };

const Page = async ({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) => {
  const { user, session } = await requireSession("/settings/sign-in");
  const [{ identity, providers }, devices, { error }] = await Promise.all([
    getIdentity(user.email, session.id),
    listDevices(user.id, session.id),
    searchParams,
  ]);

  return (
    <>
      <PasswordCard identity={identity} />
      {providers.length > 0 && (
        <ConnectedAccounts
          providers={providers}
          identity={identity}
          linkError={getLinkErrorMessage([error].flat()[0])}
        />
      )}
      <Devices devices={devices} />
    </>
  );
};

export default Page;

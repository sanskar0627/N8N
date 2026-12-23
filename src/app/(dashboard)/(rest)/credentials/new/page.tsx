import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { DetailPage } from "@/components/detail-page";
import { Card, CardContent } from "@/components/ui/card";
import { requireSession } from "@/features/auth/server/session";
import { CredentialForm } from "@/features/credentials/components/credential-form";

export const metadata: Metadata = { title: "New credential" };

const Page = async () => {
  await requireSession("/credentials/new");

  return (
    <DetailPage>
      <div>
        <BackLink href="/credentials">Credentials</BackLink>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">
          New credential
        </h1>
        <p className="text-sm text-muted-foreground">
          Save a key or webhook URL to reuse in your workflow nodes
        </p>
      </div>
      <Card className="shadow-none">
        <CardContent>
          <CredentialForm />
        </CardContent>
      </Card>
    </DetailPage>
  );
};

export default Page;

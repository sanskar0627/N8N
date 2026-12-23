"use client";

import { BackLink } from "@/components/back-link";
import { Card, CardContent } from "@/components/ui/card";
import { CREDENTIAL_CONFIG } from "../config";
import { useSuspenseCredential } from "../hooks/use-credentials";
import { CredentialForm } from "./credential-form";

export const CredentialView = ({ credentialId }: { credentialId: string }) => {
  const { data: credential } = useSuspenseCredential(credentialId);

  const config = CREDENTIAL_CONFIG[credential.type];

  return (
    <>
      <div>
        <BackLink href="/credentials">Credentials</BackLink>
        <h1 className="mt-2 text-xl font-semibold tracking-tight break-words">
          {credential.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {config.label} credential
        </p>
      </div>
      <Card className="shadow-none">
        <CardContent>
          <CredentialForm initialData={credential} />
        </CardContent>
      </Card>
    </>
  );
};

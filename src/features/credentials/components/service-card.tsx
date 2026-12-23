"use client";

import {
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  PlusIcon,
} from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CREDENTIAL_CONFIG } from "../config";
import type { CheckState } from "../hooks/use-connection-checks";
import type { ServiceWithCredentials } from "../services";
import type { SavedCredential } from "../types";
import { AddCredentialDialog } from "./add-credential-dialog";
import { CredentialRow } from "./credential-row";

const COLLAPSED_COUNT = 3;

interface ServiceCardProps {
  service: ServiceWithCredentials<SavedCredential>;
  checks: Record<string, CheckState>;
  onTest: (credentialId: string) => void;
}

const ServiceStatus = ({
  savedCount,
  hasRejected,
}: {
  savedCount: number;
  hasRejected: boolean;
}) => {
  if (savedCount === 0) {
    return <p className="text-xs text-muted-foreground">Not connected</p>;
  }
  if (hasRejected) {
    return (
      <p className="flex items-center gap-1 text-xs font-medium whitespace-nowrap text-destructive">
        <CircleAlertIcon aria-hidden className="size-3 shrink-0" />
        Needs attention
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1 text-xs font-medium whitespace-nowrap text-emerald-700">
      <CheckIcon aria-hidden className="size-3 shrink-0 stroke-3" />
      {savedCount === 1 ? "Connected" : `${savedCount} connected`}
    </p>
  );
};

export const ServiceCard = ({ service, checks, onTest }: ServiceCardProps) => {
  const titleId = useId();
  const listId = useId();
  const connectButton = useRef<HTMLButtonElement>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const { type, name, benefit, credentials, savedCount } = service;
  const isConnected = savedCount > 0;
  const canCollapse = credentials.length > COLLAPSED_COUNT + 1;
  const visible =
    canCollapse && !isExpanded
      ? credentials.slice(0, COLLAPSED_COUNT)
      : credentials;

  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        "relative flex h-full flex-col rounded-lg border bg-background transition-colors duration-150",
        !isConnected &&
          "hover:border-primary/50 hover:bg-muted/40 has-[button:focus-visible]:border-ring",
      )}
    >
      <div className="flex items-start gap-3 p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md border bg-card">
          <Image
            src={CREDENTIAL_CONFIG[type].icon}
            alt=""
            width={20}
            height={20}
            className="size-5 object-contain"
          />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="text-sm leading-5 font-medium">
            {name}
          </h3>
          <ServiceStatus
            savedCount={savedCount}
            hasRejected={credentials.some(
              ({ id }) => checks[id]?.status === "rejected",
            )}
          />
        </div>
        <Button
          ref={connectButton}
          variant={isConnected ? "ghost" : "outline"}
          size="sm"
          aria-label={isConnected ? `Add another ${name}` : `Connect ${name}`}
          onClick={() => setIsConnecting(true)}
          className={cn(
            "pointer-coarse:h-10",
            isConnected
              ? "-mr-2 text-muted-foreground"
              : "after:absolute after:inset-0 after:rounded-lg",
          )}
        >
          {isConnected && <PlusIcon aria-hidden />}
          {isConnected ? "Add" : "Connect"}
        </Button>
      </div>
      <p className="-mt-1 px-4 pb-4 text-sm text-muted-foreground">{benefit}</p>
      {credentials.length > 0 && (
        <ul
          id={listId}
          aria-label={`Saved ${name} credentials`}
          className={cn(
            canCollapse && isExpanded && "max-h-80 overflow-y-auto",
          )}
        >
          {visible.map((credential) => (
            <CredentialRow
              key={credential.id}
              credential={credential}
              check={checks[credential.id]}
              onTest={() => onTest(credential.id)}
              connectButton={connectButton}
            />
          ))}
        </ul>
      )}
      {canCollapse && (
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={listId}
          onClick={() => setIsExpanded((current) => !current)}
          className="flex items-center justify-center gap-1.5 rounded-b-lg border-t py-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors duration-150 hover:bg-muted/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {isExpanded
            ? "Show fewer"
            : `Show ${credentials.length - COLLAPSED_COUNT} more`}
          <ChevronDownIcon
            aria-hidden
            className={cn("size-3.5", isExpanded && "rotate-180")}
          />
        </button>
      )}
      <AddCredentialDialog
        open={isConnecting}
        onOpenChange={setIsConnecting}
        type={type}
        onCreated={(credential) => onTest(credential.id)}
      />
    </article>
  );
};

"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { getCredentialTypeForNode } from "@/features/credentials/config";
import { CredentialField } from "@/features/editor/components/credential-field";
import {
  NodeDialog,
  NodeDialogBody,
  NodeDialogFooter,
} from "@/features/editor/components/node-dialog";
import { SavedStepGate } from "@/features/editor/components/saved-step-gate";
import { SetupHelp } from "@/features/editor/components/setup-help";
import { TriggerVariables } from "@/features/editor/components/trigger-variables";
import { useEditor } from "@/features/editor/context";
import type { StepDialogProps } from "@/features/editor/lib/step-form";
import { asRecord } from "@/features/executions/lib/record";
import { LinkProblem } from "@/features/triggers/components/link-problem";
import { ListeningStatus } from "@/features/triggers/components/listening-status";
import { NextStepButton } from "@/features/triggers/components/next-step-button";
import { useTriggerEvents } from "@/features/triggers/hooks/use-trigger-events";
import { readSample } from "@/features/triggers/lib/sample";
import type { TelegramConnection } from "@/features/triggers/server/telegram-connection";
import { NodeType } from "@/generated/prisma/enums";
import { useTRPC } from "@/trpc/client";

const BOT_STEPS = [
  "In Telegram, open a chat with @BotFather",
  "Send /newbot and choose a name",
  "Copy the token it gives you and add it here",
];

export const TelegramTriggerDialog = ({ node, onClose }: StepDialogProps) => (
  <NodeDialog
    icon="/logos/telegram.svg"
    title="Telegram message"
    description="Runs this workflow when your bot gets a message."
    onClose={onClose}
  >
    {(requestClose) => (
      <SavedStepGate nodeId={node.id}>
        <TelegramSetup node={node} onClose={requestClose} />
      </SavedStepGate>
    )}
  </NodeDialog>
);

const TelegramSetup = ({
  node,
  onClose,
}: Pick<StepDialogProps, "node" | "onClose">) => {
  const { workflowId } = useEditor();
  const trpc = useTRPC();
  const [isConnected, setIsConnected] = useState(
    typeof node.data.connectedAt === "string",
  );
  const { data, error, refetch } = useQuery({
    ...trpc.triggers.getTelegram.queryOptions({ workflowId, nodeId: node.id }),
    staleTime: 0,
    gcTime: 0,
  });

  return (
    <>
      <NodeDialogBody>
        {error ? (
          <LinkProblem message={error.message} onRetry={() => refetch()} />
        ) : data ? (
          <BotConnection
            node={node}
            initial={data}
            canReceive={data.canReceive}
            host={data.host}
            onConnectedChange={setIsConnected}
          />
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon aria-hidden className="size-4 animate-spin" />
            Loading...
          </p>
        )}
        <TriggerVariables type={NodeType.TELEGRAM_TRIGGER} />
      </NodeDialogBody>
      <NodeDialogFooter>
        {isConnected ? (
          <NextStepButton nodeId={node.id} onClose={onClose} />
        ) : (
          <Button type="button" variant="outline" onClick={onClose}>
            Connect later
          </Button>
        )}
      </NodeDialogFooter>
    </>
  );
};

type InUse = { botUsername: string | null; workflowName: string | null };

interface BotConnectionProps {
  node: StepDialogProps["node"];
  initial: TelegramConnection;
  canReceive: boolean;
  host: string;
  onConnectedChange: (isConnected: boolean) => void;
}

const BotConnection = ({
  node,
  initial,
  canReceive,
  host,
  onConnectedChange,
}: BotConnectionProps) => {
  const { workflowId, patchSavedNode } = useEditor();
  const trpc = useTRPC();
  const { received } = useTriggerEvents(node.id);
  const [connection, setConnection] = useState(initial);
  const [inUse, setInUse] = useState<InUse | null>(null);
  const form = useForm({
    defaultValues: { credentialId: initial.credentialId },
  });
  const credentialId = form.watch("credentialId");

  const accept = (next: TelegramConnection) => {
    setConnection(next);
    onConnectedChange(next.connectedAt !== null);
    patchSavedNode(node.id, {
      credentialId: next.credentialId,
      connectedAt: next.connectedAt ?? undefined,
      botUsername: next.botUsername ?? undefined,
    });
  };
  const connect = useMutation(
    trpc.triggers.connectTelegram.mutationOptions({
      onSuccess: (result) => {
        if (result.status === "in_use") {
          setInUse(result);
          return;
        }
        setInUse(null);
        accept(result.connection);
        toast.success("Your bot is connected");
      },
    }),
  );
  const disconnect = useMutation(
    trpc.triggers.disconnectTelegram.mutationOptions({
      onSuccess: (result) => {
        accept(result);
        toast.success("Your bot is disconnected");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  const isConnected =
    connection.connectedAt !== null && connection.credentialId === credentialId;
  const start = (takeOver: boolean) =>
    connect.mutate({ workflowId, nodeId: node.id, credentialId, takeOver });
  const sample = received?.sample ?? readSample(node.data.sample);
  const last = asRecord(sample?.data.telegram);

  return (
    <>
      <Form {...form}>
        <div className="space-y-3">
          <CredentialField
            form={form}
            label="Telegram bot"
            type={getCredentialTypeForNode(NodeType.TELEGRAM_TRIGGER)}
            hasStoredSecret={false}
          />
          <SetupHelp title="How to make a bot" steps={BOT_STEPS} />
        </div>
      </Form>

      <section className="space-y-3 rounded-md border p-4">
        {isConnected ? (
          <>
            <ListeningStatus isDone>
              {connection.botUsername
                ? `@${connection.botUsername} is connected`
                : "Your bot is connected"}
            </ListeningStatus>
            <p className="text-sm text-muted-foreground">
              {typeof last.chatId === "string" ? (
                <>
                  Last message from {String(last.from)}:{" "}
                  <span className="text-foreground">
                    {String(last.text || last.kind)}
                  </span>
                </>
              ) : (
                <>
                  Send{" "}
                  {connection.botUsername ? (
                    <a
                      href={`https://t.me/${connection.botUsername}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-foreground underline underline-offset-2"
                    >
                      @{connection.botUsername}
                    </a>
                  ) : (
                    "your bot"
                  )}{" "}
                  a message in Telegram to try it. It shows up here.
                </>
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              To answer, add a Telegram step and send to{" "}
              <code className="text-foreground">{"{{telegram.chatId}}"}</code>.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate({ workflowId, nodeId: node.id })}
            >
              {disconnect.isPending && (
                <Loader2Icon aria-hidden className="animate-spin" />
              )}
              Disconnect
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm font-medium">Connect your bot</p>
            {canReceive ? (
              <p className="text-sm text-muted-foreground">
                One click tells Telegram to send this bot&apos;s messages here.
                There is nothing to copy.
              </p>
            ) : (
              <p className="text-sm text-amber-700">
                Telegram can&apos;t reach {host}. It needs an app with a public
                address that starts with https. Open M9M there to connect your
                bot.
              </p>
            )}
            {inUse && (
              <BotInUse
                {...inUse}
                isPending={connect.isPending}
                onTakeOver={() => start(true)}
              />
            )}
            {!inUse && (
              <Button
                type="button"
                disabled={!canReceive || !credentialId || connect.isPending}
                onClick={() => start(false)}
              >
                {connect.isPending && (
                  <Loader2Icon aria-hidden className="animate-spin" />
                )}
                Connect bot
              </Button>
            )}
            {connect.error && (
              <p role="alert" className="text-sm text-destructive">
                {connect.error.message}
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
};

const BotInUse = ({
  botUsername,
  workflowName,
  isPending,
  onTakeOver,
}: InUse & { isPending: boolean; onTakeOver: () => void }) => (
  <div
    role="alert"
    className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm"
  >
    <p className="text-amber-950">
      {botUsername ? `@${botUsername}` : "This bot"} already{" "}
      {workflowName
        ? `starts "${workflowName}"`
        : "sends its messages to another app"}
      . A bot can only send them to one place. Make a second bot with
      @BotFather, or move this one here.
    </p>
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={isPending}
      onClick={onTakeOver}
    >
      {isPending && <Loader2Icon aria-hidden className="animate-spin" />}
      Move it here
    </Button>
    <p className="text-xs text-amber-900">
      {workflowName ? `"${workflowName}"` : "The other app"} stops getting its
      messages.
    </p>
  </div>
);

import { TRPCError } from "@trpc/server";
import { readCredentialValue } from "@/features/credentials/lib/credential-value";
import {
  persistNodeSecret,
  readNodeSecretSafe,
} from "@/features/credentials/lib/node-secret";
import { toUserErrorMessage } from "@/features/executions/lib/execution-errors";
import { asRecord } from "@/features/executions/lib/record";
import {
  deleteTelegramWebhook,
  getTelegramBot,
  getTelegramWebhook,
  setTelegramWebhook,
} from "@/features/executions/lib/telegram";
import {
  getAppUrl,
  isPublicAddress,
} from "@/features/triggers/lib/public-address";
import { createTriggerSecret } from "@/features/triggers/lib/webhook-access";
import { CredentialType, NodeType } from "@/generated/prisma/enums";
import prisma from "@/lib/db";
import { type NodeRef, updateTrigger } from "./update-trigger";

const WEBHOOK_PATH = "/api/webhooks/telegram";
const TIMEOUT_MS = 15_000;

const getBotId = (token: string) => token.split(":", 1)[0];

export const getTelegramWebhookUrl = (workflowId: string, nodeId: string) => {
  const url = new URL(getAppUrl(WEBHOOK_PATH));
  url.searchParams.set("workflowId", workflowId);
  url.searchParams.set("nodeId", nodeId);
  return url.href;
};

const readOwnWebhook = (address: string) => {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  const own = new URL(getAppUrl(WEBHOOK_PATH));
  return url.origin === own.origin && url.pathname === own.pathname
    ? {
        workflowId: url.searchParams.get("workflowId") ?? "",
        nodeId: url.searchParams.get("nodeId") ?? "",
      }
    : null;
};

const findToken = async (credentialId: unknown, userId: string) => {
  if (typeof credentialId !== "string" || !credentialId) return null;
  const credential = await prisma.credential.findFirst({
    where: { id: credentialId, userId, type: CredentialType.TELEGRAM },
    select: { value: true },
  });
  return credential ? readCredentialValue(credential.value) : null;
};

const explain = (error: unknown) =>
  error instanceof TRPCError
    ? error
    : new TRPCError({
        code: "BAD_REQUEST",
        message: toUserErrorMessage(error).replace(/^Telegram: /, ""),
      });

const telegramNode = (workflowId: string, nodeId: string, userId: string) => ({
  workflowId,
  nodeId,
  userId,
  types: [NodeType.TELEGRAM_TRIGGER],
});

const toConnection = (data: Record<string, unknown>) => ({
  credentialId: typeof data.credentialId === "string" ? data.credentialId : "",
  botUsername: typeof data.botUsername === "string" ? data.botUsername : null,
  connectedAt: typeof data.connectedAt === "string" ? data.connectedAt : null,
});

export type TelegramConnection = ReturnType<typeof toConnection>;

const DISCONNECTED = {
  connectedAt: undefined,
  botId: undefined,
  botUsername: undefined,
  secret: undefined,
};

export const getTelegramConnection = async ({
  workflowId,
  nodeId,
  userId,
}: Omit<NodeRef, "types">) => {
  const node = await prisma.node.findFirst({
    where: {
      id: nodeId,
      workflowId,
      type: NodeType.TELEGRAM_TRIGGER,
      workflow: { userId },
    },
    select: { data: true },
  });
  const data = asRecord(node?.data);
  const token = data.connectedAt
    ? await findToken(data.credentialId, userId)
    : null;
  const isSameBot = token !== null && getBotId(token) === data.botId;
  const address = new URL(getAppUrl());
  return {
    ...toConnection(data),
    ...(isSameBot ? {} : { connectedAt: null, botUsername: null }),
    canReceive: isPublicAddress(address.href),
    host: address.host,
  };
};

type ConnectResult =
  | { status: "connected"; connection: TelegramConnection }
  | {
      status: "in_use";
      botUsername: string | null;
      workflowName: string | null;
    };

const findOwner = async ({
  workflowId,
  nodeId,
}: {
  workflowId: string;
  nodeId: string;
}) =>
  (
    await prisma.node.findFirst({
      where: { id: nodeId, workflowId, type: NodeType.TELEGRAM_TRIGGER },
      select: { workflow: { select: { name: true, userId: true } } },
    })
  )?.workflow ?? null;

export const releaseTelegramWebhook = async (
  { workflowId, nodeId }: { workflowId: string; nodeId: string },
  credentialId: unknown,
  userId: string,
) => {
  try {
    const token = await findToken(credentialId, userId);
    if (!token) return;
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const current = readOwnWebhook(await getTelegramWebhook(token, signal));
    if (current?.nodeId === nodeId && current.workflowId === workflowId) {
      await deleteTelegramWebhook(token, signal);
    }
  } catch (error) {
    console.warn(
      "[telegram] could not disconnect a bot:",
      toUserErrorMessage(error),
    );
  }
};

export const releaseTelegramTriggers = async (
  nodes: readonly {
    id: string;
    type: string;
    workflowId: string;
    data: unknown;
  }[],
  userId: string,
) => {
  for (const { id, type, workflowId, data } of nodes) {
    const { connectedAt, credentialId } = asRecord(data);
    if (type !== NodeType.TELEGRAM_TRIGGER || !connectedAt) continue;
    await releaseTelegramWebhook(
      { workflowId, nodeId: id },
      credentialId,
      userId,
    );
  }
};

export const connectTelegram = async ({
  workflowId,
  nodeId,
  userId,
  credentialId,
  takeOver,
}: {
  workflowId: string;
  nodeId: string;
  userId: string;
  credentialId: string;
  takeOver: boolean;
}): Promise<ConnectResult> => {
  const url = getTelegramWebhookUrl(workflowId, nodeId);
  if (!isPublicAddress(url)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Telegram can't reach ${new URL(url).host}. Open M9M at its public https address and connect the bot there.`,
    });
  }
  const token = await findToken(credentialId, userId);
  if (!token) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This bot was removed from your credentials. Pick another.",
    });
  }

  const node = telegramNode(workflowId, nodeId, userId);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const { username } = await getTelegramBot(token, signal);
    const currentUrl = await getTelegramWebhook(token, signal);
    const current = readOwnWebhook(currentUrl);
    const isOurs =
      current?.nodeId === nodeId && current.workflowId === workflowId;
    const owner = current && !isOurs ? await findOwner(current) : null;
    const isOwn = owner?.userId === userId;
    const isLeftOver = current !== null && !isOurs && owner === null;
    if (currentUrl && !isOurs && !isLeftOver && !takeOver) {
      return {
        status: "in_use",
        botUsername: username,
        workflowName: isOwn ? owner.name : null,
      };
    }

    let previousCredentialId: unknown;
    const prepared = await updateTrigger(node, (data) => {
      previousCredentialId = data.connectedAt ? data.credentialId : undefined;
      return readNodeSecretSafe(data.secret)
        ? null
        : { changes: { secret: persistNodeSecret(createTriggerSecret()) } };
    });
    await setTelegramWebhook(
      token,
      { url, secret: readNodeSecretSafe(prepared.secret) },
      signal,
    );
    const saved = await updateTrigger(node, () => ({
      changes: {
        credentialId,
        botId: getBotId(token),
        botUsername: username ?? undefined,
        connectedAt: new Date().toISOString(),
      },
    }));

    if (previousCredentialId && previousCredentialId !== credentialId) {
      const previousToken = await findToken(previousCredentialId, userId);
      if (previousToken && getBotId(previousToken) !== getBotId(token)) {
        await releaseTelegramWebhook(node, previousCredentialId, userId);
      }
    }
    if (current && isOwn) {
      await updateTrigger(
        telegramNode(current.workflowId, current.nodeId, userId),
        () => ({ changes: DISCONNECTED }),
      ).catch(() => {});
    }
    return { status: "connected", connection: toConnection(saved) };
  } catch (error) {
    throw explain(error);
  }
};

export const disconnectTelegram = async ({
  workflowId,
  nodeId,
  userId,
}: Omit<NodeRef, "types">) => {
  const node = telegramNode(workflowId, nodeId, userId);
  let credentialId: unknown;
  const saved = await updateTrigger(node, (data) => {
    credentialId = data.credentialId;
    return { changes: DISCONNECTED };
  });
  await releaseTelegramWebhook(node, credentialId, userId);
  return toConnection(saved);
};

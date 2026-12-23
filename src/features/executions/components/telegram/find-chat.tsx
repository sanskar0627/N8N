"use client";

import { useMutation } from "@tanstack/react-query";
import { Loader2Icon, SearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TelegramChat } from "@/features/executions/lib/telegram";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

const KIND_LABELS: Record<TelegramChat["kind"], string> = {
  person: "Person",
  group: "Group",
  channel: "Channel",
};

interface FindChatProps {
  credentialId: string;
  selectedId: string;
  onSelect: (chatId: string) => void;
}

export const FindChat = ({
  credentialId,
  selectedId,
  onSelect,
}: FindChatProps) => {
  const trpc = useTRPC();
  const search = useMutation(
    trpc.credentials.findTelegramChats.mutationOptions(),
  );
  const result = search.data;

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!credentialId || search.isPending}
        onClick={() => search.mutate({ credentialId })}
      >
        {search.isPending ? (
          <Loader2Icon aria-hidden className="animate-spin" />
        ) : (
          <SearchIcon aria-hidden />
        )}
        {result ? "Look again" : "Find my chat"}
      </Button>

      <div aria-live="polite" className="empty:hidden">
        {!credentialId && (
          <p className="text-sm text-muted-foreground">
            Choose your bot above to look up its chats.
          </p>
        )}
        {search.isError && (
          <p className="text-sm text-destructive">{search.error.message}</p>
        )}
        {result && result.chats.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No messages yet. Open{" "}
            {result.botUsername ? (
              <a
                href={`https://t.me/${result.botUsername}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-foreground underline underline-offset-2"
              >
                @{result.botUsername}
              </a>
            ) : (
              "your bot"
            )}{" "}
            in Telegram, press Start and send it any message. For a group, add
            the bot and write <code>/start</code> there. Then look again.
          </p>
        )}
        {result && result.chats.length > 0 && (
          <ul
            aria-label="Recent chats"
            className="max-h-56 divide-y overflow-y-auto rounded-md border"
          >
            {result.chats.map((chat) => (
              <li key={chat.id}>
                <button
                  type="button"
                  aria-pressed={chat.id === selectedId}
                  onClick={() => onSelect(chat.id)}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm outline-none transition-colors duration-150 hover:bg-accent focus-visible:bg-accent",
                    chat.id === selectedId && "bg-accent",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {chat.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {KIND_LABELS[chat.kind]} · {chat.id}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {chat.id === selectedId ? "Selected" : "Use this"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

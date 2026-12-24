"use client";

import { Loader2Icon, PlayIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/features/editor/components/node-icon";
import type { ExecutionStatus } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { useLiveRun } from "../hooks/use-live-run";
import type { Board } from "../lib/board-layout";
import { BoardDrawing, getMainIcon } from "./board-drawing";
import {
  BoardList,
  BoardMain,
  BoardPanel,
  BoardTab,
  ON_BOARD_BUTTON,
} from "./board-panel";

const DOTS: Record<ExecutionStatus, string> = {
  RUNNING: "bg-sky-400",
  SUCCESS: "bg-emerald-400",
  FAILED: "bg-red-400",
};

const RUN_TEXT: Record<ExecutionStatus, string> = {
  RUNNING: "Running, started",
  SUCCESS: "Worked",
  FAILED: "Failed",
};

const RunText = ({ run, updatedAt }: Pick<Board, "run" | "updatedAt">) =>
  run ? (
    <>
      <span
        aria-hidden
        className={cn(
          "mr-1.5 inline-block size-2 rounded-full",
          DOTS[run.status],
        )}
      />
      {RUN_TEXT[run.status]} <RelativeTime value={run.startedAt} />
    </>
  ) : (
    <>
      Not run yet, changed <RelativeTime value={updatedAt} />
    </>
  );

const Result = ({
  board: { run, result },
  isRunning,
}: {
  board: Board;
  isRunning: boolean;
}) => {
  if (!run || isRunning) return null;
  const isFailed = run.status === "FAILED";
  const text = isFailed ? (run.error ?? "The run stopped") : result?.text;
  if (!text) return null;

  return (
    <div className="mx-3 mb-3 rounded-lg bg-white px-4 py-3 text-foreground sm:mx-4 sm:mb-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="truncate text-xs text-muted-foreground">
          {isFailed ? "What went wrong" : `What it made: ${result?.label}`}
        </h3>
        <Link
          href={`/executions/${run.id}`}
          className="shrink-0 rounded-sm text-xs font-medium underline underline-offset-4 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          See the full run
        </Link>
      </div>
      <p
        className={cn(
          "mt-1 line-clamp-4 text-[15px] leading-6 break-words whitespace-pre-line",
          isFailed && "text-red-700",
        )}
      >
        {text}
      </p>
    </div>
  );
};

const ShownBoard = ({ board }: { board: Board }) => {
  const { runNow, isRunning, steps } = useLiveRun(board);
  const href = `/workflows/${board.id}`;
  const canRun = board.start !== null && board.setup === null;

  return (
    <BoardMain
      title={board.name}
      text={
        isRunning ? (
          <output>Running now. Watch the steps light up.</output>
        ) : board.setup ? (
          <span className="text-amber-300">{board.setup}</span>
        ) : (
          <RunText run={board.run} updatedAt={board.updatedAt} />
        )
      }
      actions={
        <>
          <Button
            size="sm"
            variant="outline"
            asChild
            className={ON_BOARD_BUTTON}
          >
            <Link href={href}>Open</Link>
          </Button>
          {canRun ? (
            <Button
              size="sm"
              aria-disabled={isRunning}
              onClick={runNow}
              className="aria-disabled:opacity-60"
            >
              {isRunning ? (
                <Loader2Icon aria-hidden className="animate-spin" />
              ) : (
                <PlayIcon aria-hidden className="fill-current" />
              )}
              {isRunning
                ? "Running"
                : board.start?.triggerId
                  ? "Run with test data"
                  : "Run it"}
            </Button>
          ) : (
            <Button size="sm" asChild>
              <Link href={href}>
                {board.steps.length === 0
                  ? "Add the first step"
                  : "Finish setup"}
              </Link>
            </Button>
          )}
        </>
      }
    >
      {board.steps.length > 0 ? (
        <BoardDrawing name={board.name} steps={steps} edges={board.edges} />
      ) : (
        <p className="m-auto max-w-xs px-6 py-14 text-center text-sm text-slate-300">
          This workflow is still empty. Open it and choose what should start it.
        </p>
      )}
      <Result board={board} isRunning={isRunning} />
    </BoardMain>
  );
};

export const LiveBoard = ({
  boards,
  defaultId,
}: {
  boards: readonly Board[];
  defaultId?: string;
}) => {
  const [shownId, setShownId] = useState(defaultId);
  const shown = boards.find(({ id }) => id === shownId) ?? boards[0];

  return (
    <BoardPanel>
      <ShownBoard key={shown.id} board={shown} />
      <BoardList
        title="Your workflows"
        footer={
          <Link
            href="/workflows"
            className="flex items-center rounded-lg px-2 py-2 text-sm text-slate-300 outline-none transition-colors duration-150 hover:bg-sidebar-accent/60 hover:text-white focus-visible:ring-3 focus-visible:ring-ring/70"
          >
            See all workflows
          </Link>
        }
      >
        {boards.map((board) => {
          const icon = getMainIcon(board.steps);
          return (
            <BoardTab
              key={board.id}
              icon={
                icon ? (
                  <IconTile icon={icon} size={36} />
                ) : (
                  <span className="flex size-9 items-center justify-center rounded-lg border border-dashed border-slate-500">
                    <PlusIcon aria-hidden className="size-4 text-slate-400" />
                  </span>
                )
              }
              title={board.name}
              text={<RunText run={board.run} updatedAt={board.updatedAt} />}
              isSelected={board.id === shown.id}
              onSelect={() => setShownId(board.id)}
            />
          );
        })}
      </BoardList>
    </BoardPanel>
  );
};

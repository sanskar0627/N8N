"use client";

import { ArrowRightIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/features/editor/components/node-icon";
import { useStartWorkflow } from "@/features/workflows/components/template-browser";
import { type ExampleBoard, findExampleOrder } from "../lib/board-layout";
import { BoardDrawing, getMainIcon } from "./board-drawing";
import {
  BoardList,
  BoardMain,
  BoardPanel,
  BoardTab,
  ON_BOARD_BUTTON,
} from "./board-panel";

const STEP_MS = 650;

const useExampleRun = (stepCount: number) => {
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (done >= stepCount) return;
    const timer = setTimeout(() => setDone(done + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [done, stepCount]);

  return done;
};

const ShownExample = ({
  example,
  isPending,
  isDisabled,
  onUse,
}: {
  example: ExampleBoard;
  isPending: boolean;
  isDisabled: boolean;
  onUse: () => void;
}) => {
  const { order, skipped } = findExampleOrder(example);
  const done = useExampleRun(order.length);
  const getStatus = (id: string) => {
    if (skipped.has(id)) return done === order.length ? "skipped" : null;
    const index = order.indexOf(id);
    if (index < done) return "success";
    return index === done ? "loading" : null;
  };

  return (
    <BoardMain
      title={example.name}
      text={example.benefit}
      actions={
        <>
          <Button
            size="sm"
            variant="outline"
            asChild
            className={ON_BOARD_BUTTON}
          >
            <Link href="/templates">See all templates</Link>
          </Button>
          <Button
            size="sm"
            disabled={isDisabled}
            aria-busy={isPending}
            onClick={onUse}
          >
            {isPending ? (
              <Loader2Icon aria-hidden className="animate-spin" />
            ) : (
              <ArrowRightIcon aria-hidden />
            )}
            Use this one
          </Button>
        </>
      }
    >
      <BoardDrawing
        name={example.name}
        steps={example.steps.map((step) => ({
          ...step,
          status: getStatus(step.id),
        }))}
        edges={example.edges}
      />
    </BoardMain>
  );
};

export const ExampleBoards = ({
  examples,
}: {
  examples: readonly ExampleBoard[];
}) => {
  const { start, pendingId, modal } = useStartWorkflow();
  const [shownId, setShownId] = useState(examples[0].id);
  const shown = examples.find(({ id }) => id === shownId) ?? examples[0];

  return (
    <>
      {modal}
      <BoardPanel>
        <ShownExample
          key={shown.id}
          example={shown}
          isPending={pendingId === shown.id}
          isDisabled={pendingId !== null}
          onUse={() => start(shown.id)}
        />
        <BoardList
          title="Examples to start with"
          footer={
            <p className="px-2 py-2 text-xs text-slate-400">
              Pick one, make it yours, then press Run.
            </p>
          }
        >
          {examples.map(({ id, name, needs, steps }) => (
            <BoardTab
              key={id}
              icon={
                <IconTile icon={getMainIcon(steps) ?? "cursor"} size={36} />
              }
              title={name}
              text={
                needs.length > 0
                  ? `Needs ${needs.join(" and ")}`
                  : "Works right away"
              }
              isSelected={id === shown.id}
              onSelect={() => setShownId(id)}
            />
          ))}
        </BoardList>
      </BoardPanel>
    </>
  );
};

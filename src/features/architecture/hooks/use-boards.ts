import { useEffect, useState } from "react";
import { loadBoard } from "../lib/load-board";
import type { BoardSketch } from "../types";

const RETRY_MS = 2_000;
const QUIET_MS = 1_000;

const whenQuiet = (task: () => void) => {
  if (typeof window.requestIdleCallback !== "function") {
    const timer = setTimeout(task, QUIET_MS);
    return () => clearTimeout(timer);
  }
  const handle = window.requestIdleCallback(task);
  return () => window.cancelIdleCallback(handle);
};

const afterPageLoad = (task: () => void) => {
  let cancel = () => {};
  const start = () => {
    cancel = whenQuiet(task);
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
  return () => {
    window.removeEventListener("load", start);
    cancel();
  };
};

export const useBoards = (
  first: BoardSketch,
  others: string[],
  wanted: string,
) => {
  const [boards, setBoards] = useState<Record<string, BoardSketch>>({
    [first.id]: first,
  });
  const board = boards[wanted];
  const isMissing = !board;

  useEffect(
    () =>
      afterPageLoad(() => {
        for (const id of others) {
          loadBoard(id).then(
            (loaded) => setBoards((current) => ({ ...current, [id]: loaded })),
            () => {},
          );
        }
      }),
    [others],
  );

  useEffect(() => {
    if (!isMissing) return;
    let isOver = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      loadBoard(wanted).then(
        (loaded) => {
          if (isOver) return;
          setBoards((current) => ({ ...current, [wanted]: loaded }));
        },
        () => {
          if (!isOver) timer = setTimeout(load, RETRY_MS);
        },
      );
    };
    load();
    return () => {
      isOver = true;
      clearTimeout(timer);
    };
  }, [isMissing, wanted]);

  return { board: board ?? first, isMissing };
};

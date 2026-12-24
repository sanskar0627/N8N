"use client";

import {
  ArrowLeft,
  ArrowRight,
  Code2,
  Expand,
  Pause,
  Play,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useBoards } from "../hooks/use-boards";
import {
  fromHash,
  getReadingTime,
  isReadable,
  move,
  type Place,
  toHash,
} from "../lib/playback";
import { getCodeLink, stories } from "../stories";
import type { BoardSketch, StoryStep } from "../types";
import { BoardView } from "./board-view";

const STILL_QUERY = "(prefers-reduced-motion: reduce)";

const watchMotion = (listener: () => void) => {
  const media = window.matchMedia(STILL_QUERY);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
};

const useIsStill = () =>
  useSyncExternalStore(
    watchMotion,
    () => window.matchMedia(STILL_QUERY).matches,
    () => false,
  );

const useView = () => {
  const ref = useRef<HTMLElement>(null);
  const [view, setView] = useState({ width: 1040, height: 720 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setView({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, view };
};

const CodeLink = ({ file }: { file: string }) => (
  <a
    href={getCodeLink(file)}
    target="_blank"
    rel="noreferrer"
    className="flex w-fit max-w-full items-start gap-2 rounded-md font-mono text-xs leading-5 text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
  >
    <Code2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <span className="[overflow-wrap:anywhere]">{file}</span>
  </a>
);

const WAITING: StoryStep = { title: "", text: "", focus: "all" };

export const Explorer = ({
  first,
  others,
}: {
  first: BoardSketch;
  others: string[];
}) => {
  const [place, setPlace] = useState<Place>({ story: 0, step: 0 });
  const [isPlaying, setIsPlaying] = useState(false);
  const [follows, setFollows] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const isStill = useIsStill();
  const { ref, view } = useView();
  const page = useRef<HTMLElement>(null);

  const story = stories[place.story];
  const step = story.steps[place.step];
  const { board, isMissing } = useBoards(first, others, story.board);
  const node = board.nodes.find(({ id }) => id === selected);
  const canZoom = !isReadable(board, view);
  const isFirst = place.story === 0 && place.step === 0;
  const isStoryEnd = place.step === story.steps.length - 1;
  const nextStory = stories[place.story + 1];

  const goTo = useCallback((next: Place) => {
    setPlace(next);
    setSelected(null);
    window.history.replaceState(null, "", toHash(stories, next));
  }, []);

  const walk = useCallback(
    (by: 1 | -1) => {
      setIsPlaying(false);
      goTo(move(stories, place, by));
    },
    [goTo, place],
  );

  useEffect(() => {
    const read = () => {
      const linked = fromHash(stories, window.location.hash);
      if (linked) setPlace(linked);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(() => {
      if (isStoryEnd) setIsPlaying(false);
      else goTo(move(stories, place, 1));
    }, getReadingTime(step));
    return () => clearTimeout(timer);
  }, [goTo, isPlaying, isStoryEnd, place, step]);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (event.key === "ArrowRight") walk(1);
      else if (event.key === "ArrowLeft") walk(-1);
      else if (event.key === "Escape") setSelected(null);
      else if (event.key === " " && !target?.closest("a, button")) {
        setIsPlaying((current) => !current);
      } else if (stories[Number(event.key) - 1]) {
        setIsPlaying(false);
        goTo({ story: Number(event.key) - 1, step: 0 });
      } else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [goTo, walk]);

  const showFullScreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void page.current?.requestFullscreen?.().catch(() => {});
  };

  const play = () => {
    if (!isPlaying && isStoryEnd) goTo({ ...place, step: 0 });
    setIsPlaying(!isPlaying);
  };

  return (
    <main
      ref={page}
      className="flex min-h-svh flex-col bg-background lg:h-svh lg:min-h-0"
    >
      <header className="flex items-center gap-3 border-b px-4 py-2.5 sm:px-5">
        <Link
          href="/login"
          prefetch={false}
          className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark className="size-7" />
          <span className="font-semibold tracking-tight">M9M</span>
        </Link>
        <h1 className="truncate text-sm text-muted-foreground">
          How it works inside
        </h1>
        <div className="ml-auto flex items-center gap-1">
          {canZoom ? (
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={!follows}
              className={cn(!follows && "bg-accent")}
              onClick={() => setFollows(!follows)}
            >
              Whole map
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            className="hidden lg:inline-flex"
            onClick={showFullScreen}
          >
            <Expand aria-hidden="true" />
            Full screen
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section
          ref={ref}
          aria-label="Drawing of how M9M works"
          className="architecture-hand sticky top-0 z-10 h-[46svh] shrink-0 overflow-hidden border-b bg-white lg:static lg:h-auto lg:min-w-0 lg:flex-1 lg:border-b-0"
        >
          <BoardView
            board={board}
            step={isMissing ? WAITING : step}
            view={view}
            follows={follows && canZoom}
            isStill={isStill}
            selected={selected}
            onSelect={(id) => {
              setIsPlaying(false);
              setSelected(id === selected ? null : id);
            }}
          />
        </section>

        <aside className="flex min-h-0 flex-col lg:w-[23.5rem] lg:shrink-0 lg:overflow-y-auto lg:border-l">
          <div className="border-b px-5 py-4">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous step"
                disabled={isFirst}
                onClick={() => walk(-1)}
              >
                <ArrowLeft aria-hidden="true" />
              </Button>
              <Button className="flex-1" onClick={play}>
                {isPlaying ? (
                  <Pause aria-hidden="true" />
                ) : (
                  <Play aria-hidden="true" />
                )}
                {isPlaying ? "Pause" : "Play this story"}
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next step"
                disabled={isStoryEnd && !nextStory}
                onClick={() => walk(1)}
              >
                <ArrowRight aria-hidden="true" />
              </Button>
            </div>
            <div className="mt-3 flex gap-1.5">
              {story.steps.map(({ title }, index) => (
                <button
                  key={title}
                  type="button"
                  aria-label={`Step ${index + 1}: ${title}`}
                  aria-current={index === place.step ? "step" : undefined}
                  className="group flex-1 rounded-full py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => {
                    setIsPlaying(false);
                    goTo({ ...place, step: index });
                  }}
                >
                  <span
                    className={cn(
                      "block h-1 rounded-full transition-colors group-hover:bg-primary/60",
                      index <= place.step ? "bg-primary" : "bg-border",
                    )}
                  />
                </button>
              ))}
            </div>
          </div>

          <div
            className="space-y-4 px-5 py-5 lg:min-h-[25.5rem] lg:shrink-0"
            aria-live="polite"
          >
            {node ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="architecture-hand text-2xl font-semibold leading-tight">
                    {node.title}
                  </h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Back to the story"
                    className="-mr-2 -mt-1"
                    onClick={() => setSelected(null)}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
                <p className="leading-relaxed">{node.about}</p>
                {node.file ? <CodeLink file={node.file} /> : null}
              </>
            ) : (
              <>
                <h2 className="architecture-hand text-2xl font-semibold leading-tight">
                  {step.title}
                </h2>
                <p className="leading-relaxed">{step.text}</p>
                {step.why ? (
                  <div className="rounded-lg bg-muted px-4 py-3 text-sm leading-relaxed">
                    <span className="font-semibold">Why: </span>
                    {step.why}
                  </div>
                ) : null}
                {step.file ? <CodeLink file={step.file} /> : null}
                {isStoryEnd && nextStory ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => goTo({ story: place.story + 1, step: 0 })}
                  >
                    Next: {nextStory.title}
                    <ArrowRight aria-hidden="true" />
                  </Button>
                ) : null}
              </>
            )}
          </div>

          <nav aria-label="Stories" className="border-t px-3 py-3">
            <ol>
              {stories.map(({ id, title }, index) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={index === place.story ? "true" : undefined}
                    className={cn(
                      "flex w-full items-baseline gap-3 rounded-md px-2 py-1.5 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                      index === place.story && "bg-accent",
                    )}
                    onClick={() => {
                      setIsPlaying(false);
                      goTo({ story: index, step: 0 });
                    }}
                  >
                    <span className="w-3 shrink-0 text-sm tabular-nums text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="text-sm font-medium">{title}</span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="hidden px-2 pt-3 text-xs text-muted-foreground lg:block">
              Arrow keys move, space plays, 1 to 9 pick a story. Click any box
              to read about it.
            </p>
          </nav>
        </aside>
      </div>
    </main>
  );
};

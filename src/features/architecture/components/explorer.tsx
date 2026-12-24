"use client";

import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Expand,
  Pause,
  Play,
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
import { stories } from "../stories";
import type { BoardSketch, Scene } from "../types";
import { BoardView } from "./board-view";
import { NodeNotes, StepNotes } from "./notes";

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

const WAITING: Scene = { title: "", focus: "all" };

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
  const [showsStories, setShowsStories] = useState(false);
  const notes = useRef<HTMLDivElement>(null);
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
  const nextLabel = isStoryEnd
    ? nextStory
      ? `Next story: ${nextStory.title}`
      : "That was the last one"
    : `Next: ${story.steps[place.step + 1].title}`;

  const goTo = useCallback((next: Place) => {
    setPlace(next);
    setSelected(null);
    setShowsStories(false);
    notes.current?.scrollTo({ top: 0 });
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
      else if (event.key === "Escape") {
        setSelected(null);
        setShowsStories(false);
      } else if (event.key === " " && !target?.closest("a, button, summary")) {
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
          {canZoom || step.shown ? (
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
            follows={follows && (canZoom || Boolean(step.shown))}
            isStill={isStill}
            selected={selected}
            onSelect={(id) => {
              setIsPlaying(false);
              setSelected(id === selected ? null : id);
              setShowsStories(false);
              notes.current?.scrollTo({ top: 0 });
            }}
          />
        </section>

        <aside className="flex min-h-0 flex-col lg:w-[27rem] lg:shrink-0 lg:border-l">
          <div className="border-b px-3 py-3">
            <button
              type="button"
              aria-expanded={showsStories}
              className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                setIsPlaying(false);
                setShowsStories(!showsStories);
              }}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-sm font-semibold tabular-nums">
                {place.story + 1}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {story.title}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                All {stories.length} stories
              </span>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform",
                  showsStories && "rotate-180",
                )}
              />
            </button>
            <div className="mt-2 flex gap-1.5 px-2">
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
            ref={notes}
            className="min-h-0 flex-1 px-5 py-5 lg:overflow-y-auto"
            aria-live="polite"
          >
            {showsStories ? (
              <nav aria-label="Stories">
                <ol className="space-y-1">
                  {stories.map(({ id, title, steps }, index) => (
                    <li key={id}>
                      <button
                        type="button"
                        aria-current={
                          index === place.story ? "true" : undefined
                        }
                        className={cn(
                          "flex w-full items-baseline gap-3 rounded-md px-3 py-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                          index === place.story && "bg-accent",
                        )}
                        onClick={() => goTo({ story: index, step: 0 })}
                      >
                        <span className="w-3 shrink-0 text-sm tabular-nums text-muted-foreground">
                          {index + 1}
                        </span>
                        <span className="flex-1 font-medium">{title}</span>
                        <span className="text-xs text-muted-foreground">
                          {steps.length} steps
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
                <p className="hidden px-3 pt-4 text-xs leading-relaxed text-muted-foreground lg:block">
                  Arrow keys move, space plays, 1 to 9 pick a story. Click any
                  box in the drawing to read why it is there.
                </p>
              </nav>
            ) : node ? (
              <NodeNotes
                key={node.id}
                node={node}
                onClose={() => setSelected(null)}
              />
            ) : (
              <StepNotes key={`${place.story}-${place.step}`} step={step} />
            )}
          </div>

          <div className="sticky bottom-0 flex items-center gap-2 border-t bg-background px-5 py-3">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous step"
              disabled={isFirst}
              onClick={() => walk(-1)}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={isPlaying ? "Pause" : "Play this story"}
              title={isPlaying ? "Pause" : "Play this story"}
              onClick={play}
            >
              {isPlaying ? (
                <Pause aria-hidden="true" />
              ) : (
                <Play aria-hidden="true" />
              )}
            </Button>
            <Button
              className="min-w-0 flex-1 justify-between"
              disabled={isStoryEnd && !nextStory}
              onClick={() => walk(1)}
            >
              <span className="truncate">{nextLabel}</span>
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </aside>
      </div>
    </main>
  );
};

import { ChevronDown, Code2, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { getCodeLink } from "../stories";
import type { NodeSketch, StoryStep } from "../types";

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

const Title = ({ children }: { children: ReactNode }) => (
  <h2 className="architecture-hand text-2xl font-semibold leading-tight">
    {children}
  </h2>
);

const Reason = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="space-y-1">
    <h3 className="text-sm font-semibold">{title}</h3>
    <p className="text-[15px] leading-relaxed text-muted-foreground">
      {children}
    </p>
  </section>
);

const Moves = ({ moves }: { moves: string[] }) => (
  <ol className="space-y-2.5">
    {moves.map((move, index) => (
      <li key={move} className="flex gap-3">
        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#c2410c] text-xs font-bold text-white">
          {index + 1}
        </span>
        <span className="text-[15px] leading-relaxed">{move}</span>
      </li>
    ))}
  </ol>
);

const Question = ({ ask, answer }: StoryStep["question"]) => (
  <details className="group rounded-lg border">
    <summary className="flex cursor-pointer list-none items-start gap-3 rounded-lg px-4 py-3 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
      <span className="flex-1 text-[15px] leading-relaxed font-medium">
        {ask}
      </span>
      <ChevronDown
        aria-hidden="true"
        className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
      />
    </summary>
    <p className="px-4 pt-2 pb-4 text-[15px] leading-relaxed text-muted-foreground">
      {answer}
    </p>
  </details>
);

export const StepNotes = ({
  step: { title, text, moves, why, instead, question, term, file },
}: {
  step: StoryStep;
}) => (
  <div className="space-y-5">
    <div className="space-y-2.5">
      <Title>{title}</Title>
      <p className="leading-relaxed">{text}</p>
    </div>
    {moves && moves.length > 1 ? <Moves moves={moves} /> : null}
    {moves?.length === 1 ? <p className="leading-relaxed">{moves[0]}</p> : null}
    <div className="space-y-4 rounded-lg bg-muted px-4 py-4">
      <Reason title="Why I did it this way">{why}</Reason>
      <Reason title={`Why not ${instead.option}?`}>{instead.reason}</Reason>
    </div>
    {term ? (
      <p className="text-sm leading-relaxed text-muted-foreground">
        <strong className="font-semibold text-foreground">{term.name}: </strong>
        {term.meaning}
      </p>
    ) : null}
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">A fair question</h3>
      <Question {...question} />
    </section>
    <CodeLink file={file} />
  </div>
);

export const NodeNotes = ({
  node: { title, about, choice, file },
  onClose,
}: {
  node: NodeSketch;
  onClose: () => void;
}) => (
  <div className="space-y-5">
    <div className="space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <Title>{title}</Title>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Back to the story"
          className="-mt-1 -mr-2"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      <p className="leading-relaxed">{about}</p>
    </div>
    {choice ? (
      <div className="space-y-4 rounded-lg bg-muted px-4 py-4">
        <Reason title="What I chose">{choice.picked}</Reason>
        <Reason title={`Why not ${choice.over}?`}>{choice.reason}</Reason>
      </div>
    ) : null}
    {file ? <CodeLink file={file} /> : null}
  </div>
);

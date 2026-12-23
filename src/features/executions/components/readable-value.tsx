import { cn } from "@/lib/utils";

const MAX_TEXT = 8_000;
const MAX_ROWS = 50;
const MAX_DEPTH = 3;

const toLabel = (key: string) => {
  const words = key
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return /^[a-z]+(?: [a-zA-Z]+)*$/.test(words)
    ? words.charAt(0).toUpperCase() + words.slice(1)
    : key;
};

const isMarkup = (text: string) => /^\s*<[!a-z]/i.test(text);

const isWebAddress = (text: string) =>
  text.length <= 2_000 && /^https?:\/\/[^\s"<>]+$/.test(text);

const Text = ({ children }: { children: string }) => {
  const isCut = children.length > MAX_TEXT;
  return (
    <>
      <span
        className={cn(
          "block break-words whitespace-pre-wrap",
          isMarkup(children) && "font-mono text-xs leading-relaxed",
        )}
      >
        {isCut ? children.slice(0, MAX_TEXT) : children}
      </span>
      {isCut && (
        <More>Only the start is shown. See Raw data for the rest.</More>
      )}
    </>
  );
};

const More = ({ children }: { children: React.ReactNode }) => (
  <span className="mt-1 block text-xs text-muted-foreground">{children}</span>
);

const Nothing = () => <span className="text-muted-foreground">Empty</span>;

export const ReadableValue = ({
  value,
  depth = 0,
}: {
  value: unknown;
  depth?: number;
}) => {
  if (value === null || value === undefined || value === "") return <Nothing />;
  if (typeof value === "string") {
    return isWebAddress(value) ? (
      <a
        href={value}
        target="_blank"
        rel="noreferrer"
        className="break-all underline underline-offset-2 hover:no-underline"
      >
        {value}
      </a>
    ) : (
      <Text>{value}</Text>
    );
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value !== "object") return String(value);

  const isList = Array.isArray(value);
  const entries = Object.entries(value);
  if (entries.length === 0) return <Nothing />;

  if (depth >= MAX_DEPTH) {
    return (
      <code className="text-xs break-all text-muted-foreground">
        <Text>{JSON.stringify(value)}</Text>
      </code>
    );
  }
  if (
    isList &&
    entries.every(([, item]) => item === null || typeof item !== "object")
  ) {
    return <Text>{value.map(String).join("\n")}</Text>;
  }

  return (
    <>
      <dl
        className={cn(
          "divide-y",
          depth > 0 && "rounded-md border bg-background px-3",
        )}
      >
        {entries.slice(0, MAX_ROWS).map(([key, child]) => {
          const isNested = child !== null && typeof child === "object";
          return (
            <div
              key={key}
              className={cn(
                "grid gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0",
                depth > 0 && "first:pt-2 last:pb-2",
                !isNested && "sm:grid-cols-[10rem_minmax(0,1fr)]",
              )}
            >
              <dt className="text-xs leading-5 break-words text-muted-foreground">
                {isList ? `Item ${Number(key) + 1}` : toLabel(key)}
              </dt>
              <dd className="min-w-0 text-sm">
                <ReadableValue value={child} depth={depth + 1} />
              </dd>
            </div>
          );
        })}
      </dl>
      {entries.length > MAX_ROWS && (
        <More>
          {entries.length - MAX_ROWS} more. See Raw data for everything.
        </More>
      )}
    </>
  );
};

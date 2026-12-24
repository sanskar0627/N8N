import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PublicLink } from "./public-link";

export type Crumb = { label: string; href: string };

export const HOME_CRUMB: Crumb = { label: "M9M", href: "/workflow-automation" };

export const Breadcrumbs = ({
  parents = [],
  current,
}: {
  parents?: Crumb[];
  current: string;
}) => (
  <nav aria-label="Breadcrumb">
    <ol className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      {[HOME_CRUMB, ...parents].map(({ label, href }) => (
        <li key={href} className="flex items-center gap-2">
          <PublicLink
            href={href}
            className="py-1 underline-offset-4 hover:text-foreground hover:underline"
          >
            {label}
          </PublicLink>
          <span aria-hidden>/</span>
        </li>
      ))}
      <li aria-current="page" className="py-1 text-foreground">
        {current}
      </li>
    </ol>
  </nav>
);

export const PublicPage = ({ children }: { children: ReactNode }) => (
  <article className="mx-auto max-w-4xl space-y-4 sm:space-y-5">
    {children}
  </article>
);

const CARD = "rounded-xl border bg-card p-5 sm:p-8";

export const Intro = ({
  title,
  answer,
  children,
}: {
  title: string;
  answer: ReactNode;
  children?: ReactNode;
}) => (
  <header className={cn(CARD, "space-y-5")}>
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
        {title}
      </h1>
      <p className="max-w-2xl leading-relaxed text-pretty">{answer}</p>
    </div>
    {children}
  </header>
);

export const Section = ({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children?: ReactNode;
}) => (
  <section className={cn(CARD, "space-y-4")}>
    <div className="space-y-1.5">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {intro && (
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {intro}
        </p>
      )}
    </div>
    {children}
  </section>
);

export const BulletList = ({ items }: { items: readonly string[] }) => (
  <ul className="max-w-2xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ul>
);

export const SignUpButton = ({ label = "Start for free" }) => (
  <Button asChild>
    <PublicLink href="/signup" className="rounded-md">
      {label}
    </PublicLink>
  </Button>
);

export const KEYBOARD_SCROLL = { tabIndex: 0 };

const ROLES = {
  table: { role: "table" },
  rowgroup: { role: "rowgroup" },
  row: { role: "row" },
  columnheader: { role: "columnheader" },
  rowheader: { role: "rowheader" },
  cell: { role: "cell" },
};

export const ComparisonTable = ({
  label,
  columns,
  rows,
}: {
  label: string;
  columns: readonly string[];
  rows: ReadonlyArray<{ name: string; cells: readonly ReactNode[] }>;
}) => (
  <table
    aria-label={label}
    {...ROLES.table}
    className="w-full border-separate border-spacing-0 text-left text-sm max-sm:block sm:rounded-lg sm:border"
  >
    <thead {...ROLES.rowgroup} className="max-sm:sr-only sm:bg-muted/60">
      <tr {...ROLES.row}>
        {columns.map((column) => (
          <th
            key={column}
            scope="col"
            {...ROLES.columnheader}
            className="p-3 font-medium"
          >
            {column}
          </th>
        ))}
      </tr>
    </thead>
    <tbody {...ROLES.rowgroup} className="max-sm:block max-sm:space-y-3">
      {rows.map(({ name, cells }) => (
        <tr
          key={name}
          {...ROLES.row}
          className="align-top max-sm:block max-sm:rounded-lg max-sm:border"
        >
          <th
            scope="row"
            {...ROLES.rowheader}
            className="p-3 font-medium max-sm:block max-sm:border-b max-sm:bg-muted/60 max-sm:py-2 sm:border-t"
          >
            {name}
          </th>
          {cells.map((cell, index) => (
            <td
              key={columns[index + 1]}
              {...ROLES.cell}
              className="px-3 leading-relaxed text-muted-foreground max-sm:block max-sm:py-2 sm:border-t sm:py-3"
            >
              <span
                aria-hidden="true"
                className="block text-xs font-medium text-foreground sm:hidden"
              >
                {columns[index + 1]}
              </span>
              {cell}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

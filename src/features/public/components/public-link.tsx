import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const FOCUS =
  "rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";
const UNDERLINE =
  "text-foreground underline underline-offset-4 hover:text-primary transition-colors duration-150";

export const PublicLink = ({
  className,
  ...props
}: ComponentProps<typeof Link>) => (
  <Link prefetch={false} className={cn(FOCUS, className)} {...props} />
);

export const TextLink = ({
  className,
  ...props
}: ComponentProps<typeof Link>) => (
  <PublicLink className={cn(UNDERLINE, className)} {...props} />
);

export const OutsideLink = ({
  className,
  ...props
}: ComponentProps<"a"> & { href: string }) => (
  <a rel="noreferrer" className={cn(FOCUS, UNDERLINE, className)} {...props} />
);

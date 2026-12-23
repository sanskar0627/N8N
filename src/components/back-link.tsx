import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import type React from "react";

export const BackLink = ({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) => (
  <Link
    href={href}
    className="-ml-1 inline-flex items-center gap-0.5 rounded-sm text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground"
  >
    <ChevronLeftIcon className="size-4" />
    {children}
  </Link>
);

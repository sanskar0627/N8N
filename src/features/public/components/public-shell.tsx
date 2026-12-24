import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { PublicLink } from "./public-link";

const HEADER_LINKS = [
  { href: "/automations", label: "Automations" },
  { href: "/integrations", label: "Integrations" },
];

const FOOTER_LINKS = [
  { href: "/workflow-automation", label: "What is M9M" },
  ...HEADER_LINKS,
  { href: "/n8n-alternative", label: "M9M and n8n compared" },
  { href: "/architecture", label: "How it works inside" },
  { href: "/login", label: "Log in" },
  { href: "/privacy", label: "Privacy" },
];

export const PublicShell = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-svh flex-col bg-canvas">
    <a
      href="#content"
      className="sr-only rounded-md bg-card px-4 py-2 text-sm focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-10 focus:ring-3 focus:ring-ring/50"
    >
      Skip to content
    </a>
    <header className="border-b bg-card px-4">
      <div className="mx-auto flex max-w-4xl items-center gap-1 py-3 sm:gap-4">
        <PublicLink
          href="/workflow-automation"
          className="mr-auto inline-flex min-h-9 items-center gap-2.5 rounded-md"
        >
          <BrandMark />
          <span className="font-semibold tracking-tight max-[375px]:sr-only">
            M9M
          </span>
        </PublicLink>
        <nav aria-label="Main" className="flex items-center">
          {HEADER_LINKS.map(({ href, label }) => (
            <PublicLink
              key={href}
              href={href}
              className="rounded-md px-1.5 py-2 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground sm:px-3"
            >
              {label}
            </PublicLink>
          ))}
        </nav>
        <Button asChild size="sm">
          <PublicLink href="/signup" className="rounded-md">
            Sign up
          </PublicLink>
        </Button>
      </div>
    </header>
    <main id="content" className="flex-1 px-4 py-6 sm:py-10">
      {children}
    </main>
    <footer className="border-t bg-card px-4">
      <div className="mx-auto max-w-4xl space-y-4 py-8 text-sm text-muted-foreground">
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {FOOTER_LINKS.map(({ href, label }) => (
              <li key={href}>
                <PublicLink
                  href={href}
                  className="inline-block py-1.5 underline-offset-4 hover:text-foreground hover:underline"
                >
                  {label}
                </PublicLink>
              </li>
            ))}
          </ul>
        </nav>
        <p>
          M9M is a side project by{" "}
          <a
            href="https://sanskarshukla.com"
            className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Sanskar Shukla
          </a>
          . Names and logos of other products belong to their owners.
        </p>
      </div>
    </footer>
  </div>
);

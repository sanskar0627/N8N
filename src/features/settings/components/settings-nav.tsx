"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SETTINGS_SECTIONS } from "../sections";

export const SettingsNav = () => {
  const pathname = usePathname();

  return (
    <nav aria-label="Settings" className="lg:w-44 lg:shrink-0">
      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 lg:flex-col lg:pb-0">
        {SETTINGS_SECTIONS.map(({ href, title }) => {
          const isActive = pathname === href;
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className="flex h-9 items-center rounded-md px-2.5 text-sm whitespace-nowrap text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-background aria-[current=page]:font-medium aria-[current=page]:text-foreground aria-[current=page]:shadow-xs sm:px-3"
              >
                {title}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

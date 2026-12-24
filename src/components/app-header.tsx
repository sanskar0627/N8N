import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { SidebarTrigger } from "@/components/ui/sidebar";

export const AppHeader = () => (
  <header className="flex h-12 shrink-0 items-center gap-2 bg-sidebar px-3 text-white md:hidden">
    <SidebarTrigger className="hover:bg-sidebar-accent hover:text-white" />
    <Link
      href="/home"
      className="flex items-center gap-2 rounded-md px-1 text-[15px] font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/70"
    >
      <BrandMark className="size-6" />
      M9M
    </Link>
  </header>
);

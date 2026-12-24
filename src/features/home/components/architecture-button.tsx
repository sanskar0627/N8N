import Link from "next/link";
import { Button } from "@/components/ui/button";

const Sketch = () => (
  <svg aria-hidden="true" viewBox="0 0 26 16" className="h-4! w-6.5! fill-none">
    <path
      d="M4 8h5c3 0 3-4.500 6-4.500h7M9 8c3 0 3 4.500 6 4.500h7"
      strokeWidth="1.500"
      strokeLinecap="round"
      className="stroke-slate-400 group-hover/architecture:animate-flow group-hover/architecture:stroke-white"
    />
    <rect x="1" y="5" width="6" height="6" rx="2" className="fill-primary" />
    <circle cx="22" cy="3.500" r="3" className="fill-sky-400" />
    <circle cx="22" cy="12.500" r="3" className="fill-emerald-400" />
  </svg>
);

export const ArchitectureButton = () => (
  <Button
    size="sm"
    asChild
    className="group/architecture h-9 bg-sidebar text-white hover:bg-sidebar-accent md:h-8 pointer-coarse:h-10"
  >
    <Link href="/architecture" prefetch={false}>
      <Sketch />
      Architecture
    </Link>
  </Button>
);

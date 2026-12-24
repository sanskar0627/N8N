import {
  AlarmClockIcon,
  GithubIcon,
  GlobeIcon,
  HourglassIcon,
  MousePointerClickIcon,
  PenLineIcon,
  SplitIcon,
  TriangleAlertIcon,
  WebhookIcon,
} from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

const GLYPHS = {
  globe: GlobeIcon,
  cursor: MousePointerClickIcon,
  schedule: AlarmClockIcon,
  webhook: WebhookIcon,
  github: GithubIcon,
  split: SplitIcon,
  text: PenLineIcon,
  wait: HourglassIcon,
  failed: TriangleAlertIcon,
};

const GLYPH_COLORS: Record<keyof typeof GLYPHS, string> = {
  globe: "text-sky-600",
  cursor: "text-violet-600",
  schedule: "text-amber-600",
  webhook: "text-pink-600",
  github: "text-slate-900",
  split: "rotate-90 text-emerald-600",
  text: "text-indigo-600",
  wait: "text-orange-600",
  failed: "text-red-600",
};

const TILE_COLORS: Record<keyof typeof GLYPHS, string> = {
  globe: "from-sky-400 to-sky-600",
  cursor: "from-violet-400 to-violet-600",
  schedule: "from-amber-400 to-amber-600",
  webhook: "from-pink-400 to-pink-600",
  github: "from-slate-700 to-slate-900",
  split: "from-emerald-400 to-emerald-600",
  text: "from-indigo-400 to-indigo-600",
  wait: "from-orange-400 to-orange-600",
  failed: "from-red-400 to-red-600",
};

const isGlyph = (icon: string): icon is keyof typeof GLYPHS => icon in GLYPHS;

export const NodeIcon = ({
  icon,
  size = 20,
  className,
}: {
  icon: string;
  size?: number;
  className?: string;
}) => {
  if (isGlyph(icon)) {
    const Glyph = GLYPHS[icon];
    return (
      <Glyph
        aria-hidden
        style={{ width: size, height: size }}
        className={cn("shrink-0", GLYPH_COLORS[icon], className)}
      />
    );
  }
  return (
    <Image
      src={icon}
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={cn("shrink-0 object-contain", className)}
    />
  );
};

export const IconTile = ({
  icon,
  size,
  isMuted,
  className,
}: {
  icon: string;
  size: number;
  isMuted?: boolean;
  className?: string;
}) => {
  const hasColor = isGlyph(icon) && !isMuted;

  return (
    <span
      style={{ width: size, height: size }}
      className={cn(
        "flex shrink-0 items-center justify-center",
        size > 40 ? "rounded-xl" : "rounded-lg",
        hasColor
          ? [
              "bg-linear-to-b shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]",
              TILE_COLORS[icon],
            ]
          : isMuted
            ? "bg-slate-700"
            : "bg-white shadow-[inset_0_0_0_1px_rgb(15_23_42/0.1)]",
        className,
      )}
    >
      <NodeIcon
        icon={icon}
        size={Math.round(size * (isGlyph(icon) ? 0.52 : 0.58))}
        className={
          isMuted
            ? "text-slate-300 opacity-60"
            : hasColor
              ? "text-white"
              : undefined
        }
      />
    </span>
  );
};

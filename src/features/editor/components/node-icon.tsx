import {
  CalendarClockIcon,
  CircleAlertIcon,
  GithubIcon,
  GlobeIcon,
  MousePointerIcon,
  SplitIcon,
  TextCursorInputIcon,
  TimerIcon,
  WebhookIcon,
} from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

const GLYPHS = {
  globe: GlobeIcon,
  cursor: MousePointerIcon,
  schedule: CalendarClockIcon,
  webhook: WebhookIcon,
  github: GithubIcon,
  split: SplitIcon,
  text: TextCursorInputIcon,
  wait: TimerIcon,
  failed: CircleAlertIcon,
};

export const NodeIcon = ({
  icon,
  size = 20,
  className,
}: {
  icon: string;
  size?: number;
  className?: string;
}) => {
  if (icon in GLYPHS) {
    const Glyph = GLYPHS[icon as keyof typeof GLYPHS];
    return (
      <Glyph
        aria-hidden
        style={{ width: size, height: size }}
        className={cn("shrink-0 text-muted-foreground", className)}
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

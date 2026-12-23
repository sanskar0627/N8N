import { cn } from "@/lib/utils";
import { getInitials } from "../lib/profile";

export const UserAvatar = ({
  user,
  className,
}: {
  user: { name?: string | null; email: string; image?: string | null };
  className?: string;
}) => (
  <span
    aria-hidden
    className={cn(
      "relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/85 text-xs font-medium text-white select-none",
      className,
    )}
  >
    {getInitials(user)}
    {user.image && (
      <span
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${JSON.stringify(user.image)})` }}
      />
    )}
  </span>
);

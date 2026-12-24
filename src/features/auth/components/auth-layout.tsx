import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { RememberTimeZone } from "@/features/account/components/remember-time-zone";

export const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-canvas p-4 py-8 sm:p-10">
      <RememberTimeZone />
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link
          href="/login"
          prefetch={false}
          className="flex items-center justify-center gap-2.5 self-center rounded-md"
        >
          <BrandMark className="size-8" />
          <span className="text-lg font-semibold tracking-tight text-foreground">
            M9M
          </span>
        </Link>
        {children}
        <div className="flex justify-center gap-5 text-xs text-muted-foreground">
          <Link
            href="/architecture"
            prefetch={false}
            className="rounded-md underline-offset-4 hover:text-foreground hover:underline"
          >
            How it works
          </Link>
          <Link
            href="/privacy"
            prefetch={false}
            className="rounded-md underline-offset-4 hover:text-foreground hover:underline"
          >
            Privacy
          </Link>
        </div>
      </div>
    </main>
  );
};

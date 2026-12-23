import type { Metadata } from "next";
import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-col bg-canvas">
      <MessagePage
        title="Page not found"
        description="The address may be wrong, or the page may have been removed."
      >
        <Button asChild>
          <Link href="/workflows">Go to workflows</Link>
        </Button>
      </MessagePage>
    </main>
  );
}

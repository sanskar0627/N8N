import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <MessagePage
      title="We couldn't find that"
      description="It may have been deleted, or it belongs to another account."
    >
      <Button variant="outline" asChild>
        <Link href="/workflows">Go to workflows</Link>
      </Button>
    </MessagePage>
  );
}

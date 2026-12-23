import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { requireSession } from "@/features/auth/server/session";
import {
  EditorError,
  EditorLoading,
} from "@/features/editor/components/editor";
import { WorkflowEditor } from "@/features/editor/components/workflow-editor";
import { prefetchWorkflow } from "@/features/workflows/server/prefetch";
import prisma from "@/lib/db";
import { HydrateClient } from "@/trpc/server";

export const metadata: Metadata = { title: "Workflow editor" };

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface PageProps {
  params: Promise<{
    workflowId: string;
  }>;
}

const Page = async ({ params }: PageProps) => {
  const { workflowId } = await params;
  const { user } = await requireSession(`/workflows/${workflowId}`);
  const workflow = await prisma.workflow.findFirst({
    where: { id: workflowId, userId: user.id },
    select: { id: true },
  });
  if (!workflow) notFound();
  prefetchWorkflow(workflowId);

  return (
    <HydrateClient>
      <ErrorBoundary fallback={<EditorError />}>
        <Suspense fallback={<EditorLoading />}>
          <WorkflowEditor workflowId={workflowId} />
        </Suspense>
      </ErrorBoundary>
    </HydrateClient>
  );
};

export default Page;

import type { Metadata } from "next";
import { getShell } from "@/features/account/server/shell";
import { requireSession } from "@/features/auth/server/session";
import { PlanOverview } from "@/features/settings/components/plan-overview";

export const metadata: Metadata = { title: "Plan" };

const Page = async () => {
  const { user } = await requireSession("/settings/plan");
  const { workflowCount, activeScheduleCount } = await getShell(user.id);
  return <PlanOverview usage={{ workflowCount, activeScheduleCount }} />;
};

export default Page;

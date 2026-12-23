import { accountRouter } from "@/features/account/server/routers";
import { aiRouter } from "@/features/ai/server/router";
import { credentialsRouter } from "@/features/credentials/server/routers";
import { executionsRouter } from "@/features/executions/server/routers";
import { stepOptionsRouter } from "@/features/executions/server/step-options";
import { billingRouter } from "@/features/subscriptions/server/routers";
import { triggersRouter } from "@/features/triggers/server/routers";
import { workflowsRouter } from "@/features/workflows/server/routers";
import { createTRPCRouter } from "../init";

export const appRouter = createTRPCRouter({
  account: accountRouter,
  ai: aiRouter,
  billing: billingRouter,
  credentials: credentialsRouter,
  executions: executionsRouter,
  stepOptions: stepOptionsRouter,
  triggers: triggersRouter,
  workflows: workflowsRouter,
});
export type AppRouter = typeof appRouter;

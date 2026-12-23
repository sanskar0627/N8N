import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { EventEmitter } = await import("node:events");
    EventEmitter.defaultMaxListeners = 20;
    await import("../sentry.server.config");
    const { findEnvProblems } = await import("./lib/env-check");
    for (const problem of findEnvProblems(process.env)) {
      console.error(`[config] ${problem}`);
    }
    if (process.env.NEXT_PHASE !== "phase-production-build") {
      const { startScheduler } = await import(
        "./features/triggers/lib/scheduler"
      );
      startScheduler();
      const { startRunHistoryCleanup } = await import(
        "./features/executions/lib/run-history"
      );
      startRunHistoryCleanup();
    }
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

export const onRequestError = Sentry.captureRequestError;

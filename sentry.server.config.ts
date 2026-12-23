import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./src/lib/sentry-options";

Sentry.init({
  ...sentryOptions,
  integrations: [
    Sentry.vercelAIIntegration({ recordInputs: false, recordOutputs: false }),
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});

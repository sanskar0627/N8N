import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./src/lib/sentry-options";

Sentry.init({
  ...sentryOptions,
  integrations: [
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});

import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "./src/lib/sentry-options";

const SECRET_URL_HOSTS = [
  "api.telegram.org",
  "hooks.slack.com",
  "discord.com",
  "discordapp.com",
];

Sentry.init({
  ...sentryOptions,
  integrations: [
    Sentry.nativeNodeFetchIntegration({
      ignoreOutgoingRequests: (url) =>
        SECRET_URL_HOSTS.some((host) => url.includes(host)),
    }),
    Sentry.vercelAIIntegration({ recordInputs: false, recordOutputs: false }),
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
});

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

export const isLocalAddress = (address: string | undefined) => {
  try {
    return LOCAL_HOSTS.includes(new URL(address ?? "").hostname);
  } catch {
    return false;
  }
};

const currentAddress = () =>
  typeof window === "undefined"
    ? process.env.BETTER_AUTH_URL
    : window.location.origin;

export const sentryOptions = {
  dsn: "https://e20216a85d7822af3c8f11002446a596@o4511943031062528.ingest.us.sentry.io/4511943049412608",
  enabled:
    process.env.NODE_ENV === "production" && !isLocalAddress(currentAddress()),
  tracesSampleRate: 0.1,
  enableLogs: true,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
    stackFrameVariables: false,
  },
};

import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const noIndex = [{ key: "X-Robots-Tag", value: "noindex" }];

const privatePaths = [
  "/api/:path*",
  "/:section(home|templates|settings|help|workflows|credentials|executions)/:path*",
];

const authVariants = ["next", "error", "deleted"].map((key) => ({
  source: "/:page(login|signup)",
  has: [{ type: "query" as const, key }],
  headers: noIndex,
}));

const publicFileCaching = [
  {
    key: "Cache-Control",
    value: "public, max-age=86400, stale-while-revalidate=604800",
  },
];

const publicFiles = [
  "/logo/:path*",
  "/logos/:path*",
  "/og/:path*",
  "/og-image.png",
];

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ["pg", "@prisma/adapter-pg"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...privatePaths.map((source) => ({ source, headers: noIndex })),
      ...authVariants,
      ...publicFiles.map((source) => ({ source, headers: publicFileCaching })),
    ];
  },
  async redirects() {
    return [
      {
        source: "/",
        destination: "/home",
        permanent: false,
      },
      {
        source: "/:typo(arctecture|architechture|arcitecture)",
        destination: "/architecture",
        permanent: false,
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: "sanskar-aa",

  project: "m8m",

  silent: !process.env.CI,

  widenClientFileUpload: true,

  tunnelRoute: "/monitoring",

  webpack: {
    automaticVercelMonitors: true,

    treeshake: {
      removeDebugLogging: true,
    },
  },
});

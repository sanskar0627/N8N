import { checkout, polar, portal } from "@polar-sh/better-auth";
import { betterAuth } from "better-auth";
import { getIP } from "better-auth/api";
import { FRESH_SESSION_SECONDS } from "@/features/account/lib/sign-in-methods";
import {
  createAuthGuard,
  PRIVATE_AUTH_PATHS,
} from "@/features/account/server/auth-guard";
import { alertAboutSignIn } from "@/features/account/server/sign-in-alert";
import { authDatabase } from "@/lib/auth-adapter";
import { customerStates } from "@/lib/polar-customer";
import { POLAR_PRO_PRODUCT_ID, polarClient } from "./polar";

const provider = (clientId?: string, clientSecret?: string) =>
  clientId && clientSecret ? { clientId, clientSecret } : undefined;

const configuredProviders = () => {
  const google = provider(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
  );
  const github = provider(
    process.env.GITHUB_CLIENT_ID,
    process.env.GITHUB_CLIENT_SECRET,
  );

  return { ...(google && { google }), ...(github && { github }) };
};

const trustedProxies = () => [
  "127.0.0.0/8",
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "::1/128",
  "fc00::/7",
  ...(process.env.TRUSTED_PROXIES ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean),
];

const ipAddress = { trustedProxies: trustedProxies() };

const SHARED_SIGN_IN_LIMIT = { window: 10, max: 100 };
const CHECKS_PASSWORD = /\/(sign-|change-password|delete-user)/;

export const DELETE_ACCOUNT_LIMIT = { window: 60, max: 5 };

type RateLimit = { window: number; max: number };

export const limitWithoutVisitorIp = (
  request: Request,
  perVisitor: RateLimit,
): RateLimit | false => {
  if (getIP(request, { advanced: { ipAddress } })) return perVisitor;
  return new URL(request.url).pathname.match(CHECKS_PASSWORD)
    ? SHARED_SIGN_IN_LIMIT
    : false;
};

const socialProviders = configuredProviders();

export const auth = betterAuth({
  database: authDatabase,
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  socialProviders,
  session: { freshAge: FRESH_SESSION_SECONDS },
  user: {
    deleteUser: {
      enabled: true,
      afterDelete: async ({ id }) => {
        customerStates.forget(id);
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        after: async ({ id, userId }) => {
          void alertAboutSignIn({ id, userId });
        },
      },
    },
  },
  disabledPaths: PRIVATE_AUTH_PATHS,
  hooks: { before: createAuthGuard(Object.keys(socialProviders)) },
  onAPIError: { errorURL: "/login" },
  advanced: {
    ipAddress,
  },
  rateLimit: {
    customRules: {
      "/delete-user": (request) =>
        limitWithoutVisitorIp(request, DELETE_ACCOUNT_LIMIT),
      "/**": limitWithoutVisitorIp,
    },
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "github"],
      requireLocalEmailVerified: true,
      allowDifferentEmails: true,
    },
  },
  plugins: [
    polar({
      client: polarClient,
      createCustomerOnSignUp: false,
      use: [
        checkout({
          products: [
            {
              productId: POLAR_PRO_PRODUCT_ID,
              slug: "pro",
            },
          ],
          successUrl: process.env.POLAR_SUCCESS_URL,
          authenticatedUsersOnly: true,
        }),
        portal(),
      ],
    }),
  ],
});

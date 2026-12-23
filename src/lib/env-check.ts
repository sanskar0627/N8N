type Env = Record<string, string | undefined>;

const REQUIRED = {
  DATABASE_URL: "nothing can be loaded or saved",
  BETTER_AUTH_SECRET: "nobody can sign in",
  BETTER_AUTH_URL: "sign-in is refused and links point to the wrong address",
  ENCRYPTION_KEY: "credentials and webhook secrets cannot be saved or read",
} as const;

export const findEnvProblems = (env: Env): string[] => {
  const problems = Object.entries(REQUIRED).flatMap(([name, effect]) =>
    env[name]?.trim() ? [] : [`${name} is not set: ${effect}`],
  );

  const key = env.ENCRYPTION_KEY?.trim();
  if (key && key.length < 16) {
    problems.push("ENCRYPTION_KEY must be at least 16 characters");
  }

  if (
    env.NODE_ENV === "production" &&
    env.BETTER_AUTH_URL?.startsWith("http://") &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(env.BETTER_AUTH_URL)
  ) {
    problems.push(
      "BETTER_AUTH_URL uses http, so session cookies are sent without the Secure flag",
    );
  }

  return problems;
};

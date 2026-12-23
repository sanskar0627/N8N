import assert from "node:assert/strict";
import { test } from "node:test";
import { describeDevice } from "../src/features/account/lib/device";
import {
  pickTimeZone,
  preferencesSchema,
  readPreferences,
} from "../src/features/account/lib/preferences";
import {
  cleanName,
  getChosenName,
  getFirstName,
  getInitials,
  getNameProblem,
} from "../src/features/account/lib/profile";
import {
  canRemoveAccount,
  FRESH_SESSION_SECONDS,
  isFreshSession,
} from "../src/features/account/lib/sign-in-methods";
import { PRIVATE_AUTH_PATHS } from "../src/features/account/server/auth-guard";
import { getLinkErrorMessage } from "../src/features/settings/link-errors";
import {
  auth,
  DELETE_ACCOUNT_LIMIT,
  limitWithoutVisitorIp,
} from "../src/lib/auth";

test("the only usable way to sign in can never be removed", () => {
  const password = { id: "p", providerId: "credential" };
  const github = { id: "g", providerId: "github" };
  const google = { id: "o", providerId: "google" };

  assert.equal(canRemoveAccount([github], "g", ["github"]), false);
  assert.equal(canRemoveAccount([github, password], "g", ["github"]), true);
  assert.equal(
    canRemoveAccount([github, google], "g", ["github", "google"]),
    true,
  );
  assert.equal(canRemoveAccount([github, google], "g", ["github"]), false);
});

test("a session counts as fresh for one day after signing in", () => {
  const now = Date.now();
  const at = (seconds: number) => ({
    createdAt: new Date(now - seconds * 1000),
  });
  assert.equal(isFreshSession(at(60), now), true);
  assert.equal(isFreshSession(at(FRESH_SESSION_SECONDS), now), false);
  assert.equal(auth.options.session.freshAge, FRESH_SESSION_SECONDS);
});

test("endpoints that leak tokens or skip the guards are closed", () => {
  assert.deepEqual(auth.options.disabledPaths, PRIVATE_AUTH_PATHS);
  for (const path of [
    "/list-sessions",
    "/unlink-account",
    "/verify-password",
  ]) {
    assert.ok(PRIVATE_AUTH_PATHS.includes(path));
  }
});

test("password guesses are limited on every page that checks one", () => {
  const request = (path: string, ip?: string) =>
    new Request(`https://m9m.test/api/auth${path}`, {
      headers: ip ? { "x-forwarded-for": ip } : {},
    });
  for (const path of ["/sign-in/email", "/change-password", "/delete-user"]) {
    assert.notEqual(
      limitWithoutVisitorIp(request(path), DELETE_ACCOUNT_LIMIT),
      false,
      path,
    );
  }
  assert.deepEqual(
    limitWithoutVisitorIp(
      request("/delete-user", "203.0.113.7"),
      DELETE_ACCOUNT_LIMIT,
    ),
    DELETE_ACCOUNT_LIMIT,
  );
});

test("names are cleaned, checked and shown with care", () => {
  const email = "priya@test.dev";
  assert.equal(cleanName("  Priya \n  Nair\u0000 "), "Priya Nair");
  assert.equal(getNameProblem("   "), "Enter your name");
  assert.match(getNameProblem("x".repeat(81)) ?? "", /at most 80/);
  assert.equal(getChosenName({ name: email, email }), "");
  assert.equal(getFirstName({ name: "Priya Nair", email }), "Priya");
  assert.equal(getInitials({ name: "Priya K Nair", email }), "PN");
  assert.equal(getInitials({ name: email, email }), "P");
});

test("devices are named from the browser text", () => {
  const label = (text: string) => describeDevice(text).label;
  assert.equal(
    label(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
    ),
    "Chrome on Mac",
  );
  assert.equal(
    label(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1",
    ),
    "Safari on iPhone",
  );
  assert.equal(describeDevice(null).label, "Unknown device");
});

test("a time zone is only used when it exists", () => {
  assert.equal(pickTimeZone(null, "Asia/Kolkata"), "Asia/Kolkata");
  assert.equal(pickTimeZone("Europe/Paris", "Asia/Kolkata"), "Europe/Paris");
  assert.equal(pickTimeZone(null, "Mars/Base"), "UTC");
  assert.equal(
    preferencesSchema.safeParse({ timeZone: "Mars/Base" }).success,
    false,
  );
  assert.deepEqual(readPreferences("broken"), { timeZone: null });
});

test("any error code in the address gives a sentence", () => {
  for (const code of ["constructor", "__proto__", "unable_to_link_account"]) {
    assert.equal(
      getLinkErrorMessage(code),
      "We couldn't connect that account. Try again.",
    );
  }
  assert.equal(getLinkErrorMessage(undefined), null);
});

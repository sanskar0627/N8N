import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TRPCClientError } from "@trpc/client";
import { z } from "zod";
import {
  getAuthErrorMessage,
  getOAuthErrorMessage,
} from "../src/features/auth/lib/auth-error";
import {
  getSafeReturnPath,
  loginPath,
  pathWithSearch,
} from "../src/features/auth/lib/return-path";
import {
  checkLogin,
  checkSignup,
  EMAIL_PATTERN,
} from "../src/features/auth/lib/validation";
import {
  getExecutionPollInterval,
  getOutputPreview,
  splitOutputWarnings,
} from "../src/features/executions/components/execution-view-utils";
import { getPageCorrection, listParams } from "../src/hooks/list-params";
import { shouldRetryQuery } from "../src/hooks/query-errors";

describe("return path after login", () => {
  it("keeps paths inside the app", () => {
    assert.equal(
      getSafeReturnPath("/executions/abc?x=1#top"),
      "/executions/abc?x=1#top",
    );
  });

  it("rejects anything that could leave the app or loop", () => {
    for (const value of [
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "/\t/evil.test",
      "/.//evil.test",
      "/x/..//evil.test",
      "javascript:alert(1)",
      "/login?next=/login",
      "/signup",
      "/api/auth/sign-out",
      "/",
      "",
      undefined,
      ["/a", "/b"],
    ]) {
      assert.equal(getSafeReturnPath(value), "/home", String(value));
    }
  });

  it("only adds next when it matters", () => {
    assert.equal(loginPath("/home"), "/login");
    assert.equal(
      loginPath("/credentials?page=2"),
      "/login?next=%2Fcredentials%3Fpage%3D2",
    );
  });

  it("rebuilds a path with repeated and missing params", () => {
    assert.equal(
      pathWithSearch("/x", { a: ["1", "2"], b: undefined, c: "d e" }),
      "/x?a=1&a=2&c=d+e",
    );
    assert.equal(pathWithSearch("/x", {}), "/x");
  });
});

describe("auth messages", () => {
  it("doesn't leave a failed request without a message", () => {
    assert.match(getAuthErrorMessage({}), /Try again/);
    assert.match(getAuthErrorMessage({ status: 500 }), /Try again/);
    assert.match(getAuthErrorMessage({ status: 429 }), /Too many attempts/);
    assert.match(
      getAuthErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 }),
      /don't match/,
    );
  });

  it("explains provider errors and ignores their absence", () => {
    assert.equal(getOAuthErrorMessage(undefined), null);
    assert.equal(
      getOAuthErrorMessage("access_denied"),
      "Sign-in was cancelled.",
    );
    assert.ok(getOAuthErrorMessage("anything_else"));
  });

  it("asks for the same password length as the server", () => {
    const values = (password: string) => ({
      email: "a@test.dev",
      password,
      confirmPassword: password,
    });
    const isAccepted = (password: string) =>
      Object.values(checkSignup(values(password))).every((it) => it === null);
    assert.equal(isAccepted("1234567"), false);
    assert.equal(isAccepted("12345678"), true);
    assert.equal(isAccepted("x".repeat(128)), true);
    assert.equal(isAccepted("x".repeat(129)), false);
  });

  it("says what to fix in each field", () => {
    assert.deepEqual(checkLogin({ email: "", password: "" }), {
      email: "Enter a valid email address",
      password: "Enter your password",
    });
    const signup = { email: "a@test.dev", password: "12345678" };
    assert.deepEqual(checkSignup({ ...signup, confirmPassword: "" }), {
      email: null,
      password: null,
      confirmPassword: "Enter your password again",
    });
    assert.equal(
      checkSignup({ ...signup, confirmPassword: "1234567" }).confirmPassword,
      "Passwords don't match",
    );
  });

  it("accepts the same email addresses as the rest of the app", () => {
    for (const email of [
      "",
      "a@test",
      "a@test.dev",
      "a+b.c@sub-domain.test.dev",
      ".a@test.dev",
      "a..b@test.dev",
      "a.@test.dev",
      "a@-test.dev",
      " a@test.dev",
      "é@test.dev",
    ]) {
      assert.equal(
        EMAIL_PATTERN.test(email),
        z.email().safeParse(email).success,
        email,
      );
    }
  });
});

describe("list params", () => {
  it("falls back to defaults for unusable page values", () => {
    for (const value of ["0", "-1", "abc", "1.5", "99999999999"]) {
      assert.equal(listParams.page.parseServerSide(value), 1, value);
    }
    assert.equal(listParams.page.parseServerSide("3"), 3);
    assert.equal(listParams.pageSize.parseServerSide("5000"), 10);
  });

  it("moves off pages that no longer exist", () => {
    assert.equal(getPageCorrection({ page: 3, totalPages: 2 }), 2);
    assert.equal(getPageCorrection({ page: 2, totalPages: 0 }), 1);
    assert.equal(getPageCorrection({ page: 2, totalPages: 2 }), null);
    assert.equal(getPageCorrection({ page: 1, totalPages: 0 }), null);
  });
});

describe("query retries", () => {
  const rejected = (httpStatus: number) =>
    new TRPCClientError("x", {
      result: {
        error: { code: -32000, message: "x", data: { httpStatus } },
      } as never,
    });

  it("gives up at once on rejected requests", () => {
    assert.equal(shouldRetryQuery(0, rejected(404)), false);
    assert.equal(shouldRetryQuery(0, rejected(401)), false);
  });

  it("retries server and network failures a little", () => {
    assert.equal(shouldRetryQuery(0, rejected(500)), true);
    assert.equal(shouldRetryQuery(0, new Error("offline")), true);
    assert.equal(shouldRetryQuery(2, rejected(500)), false);
  });
});

describe("execution polling", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  const run = (status: "RUNNING" | "SUCCESS", secondsAgo: number) => ({
    status,
    startedAt: new Date(now - secondsAgo * 1000),
  });

  it("stops when nothing is running", () => {
    assert.equal(getExecutionPollInterval([], now), false);
    assert.equal(getExecutionPollInterval([run("SUCCESS", 1)], now), false);
  });

  it("slows down and finally stops for stuck runs", () => {
    assert.equal(getExecutionPollInterval([run("RUNNING", 5)], now), 2_000);
    assert.equal(getExecutionPollInterval([run("RUNNING", 300)], now), 15_000);
    assert.equal(getExecutionPollInterval([run("RUNNING", 7200)], now), false);
    assert.equal(
      getExecutionPollInterval([run("RUNNING", 7200), run("RUNNING", 5)], now),
      2_000,
    );
  });
});

describe("output preview", () => {
  it("cuts only long text", () => {
    assert.deepEqual(getOutputPreview("abc", 3), {
      text: "abc",
      isTruncated: false,
    });
    assert.deepEqual(getOutputPreview("abcd", 3), {
      text: "abc",
      isTruncated: true,
    });
  });
});

describe("output warnings", () => {
  it("separates engine warnings from the output", () => {
    assert.deepEqual(
      splitOutputWarnings({ a: 1, _warnings: ["a: note", "a: note"] }),
      { warnings: ["a: note"], value: { a: 1 } },
    );
  });

  it("leaves other output alone", () => {
    for (const output of [null, "x", [1], { a: 1 }, { _warnings: 3 }]) {
      assert.deepEqual(splitOutputWarnings(output), {
        warnings: [],
        value: output,
      });
    }
  });
});

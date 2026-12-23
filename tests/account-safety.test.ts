import assert from "node:assert/strict";
import { test } from "node:test";
import { auth } from "../src/lib/auth";
import { canAdoptCustomerByEmail } from "../src/lib/polar-customer";

test("social sign-in never links to an unverified password account", () => {
  assert.equal(
    auth.options.account.accountLinking.requireLocalEmailVerified,
    true,
  );
});

test("an unverified email cannot claim an existing billing customer", () => {
  assert.equal(canAdoptCustomerByEmail({ emailVerified: false }), false);
  assert.equal(canAdoptCustomerByEmail({ emailVerified: true }), true);
});

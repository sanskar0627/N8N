import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestCredentialName } from "@/features/credentials/lib/suggest-name";

test("suggests a credential name that isn't used yet", () => {
  assert.equal(suggestCredentialName("Slack", []), "Slack");
  assert.equal(suggestCredentialName("Slack", ["Slack"]), "Slack 2");
  assert.equal(suggestCredentialName("Slack", ["Slack", "Slack 2"]), "Slack 3");
});

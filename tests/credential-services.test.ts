import assert from "node:assert/strict";
import { test } from "node:test";
import { CREDENTIAL_TYPES } from "../src/features/credentials/config";
import {
  CREDENTIAL_SERVICE_GROUPS,
  findServices,
} from "../src/features/credentials/services";
import { getNodeDefinition } from "../src/features/editor/lib/node-definitions";

const saved = [
  { type: "SLACK", name: "Support channel" },
  { type: "SLACK", name: "Team updates" },
  { type: "GEMINI", name: "Personal" },
];

const namesFor = (search: string) =>
  findServices(saved, search).groups.flatMap(({ services }) =>
    services.map(({ name }) => name),
  );

test("offers every credential type exactly once", () => {
  const offered = CREDENTIAL_SERVICE_GROUPS.flatMap(({ services }) =>
    services.map(({ type }) => type),
  );
  assert.deepEqual([...offered].sort(), [...CREDENTIAL_TYPES].sort());
});

test("lists all services with their credentials when nothing is searched", () => {
  const { groups, keyless } = findServices(saved);
  const services = groups.flatMap((group) => group.services);

  assert.equal(services.length, CREDENTIAL_TYPES.length);
  assert.equal(services.find(({ type }) => type === "SLACK")?.savedCount, 2);
  assert.equal(keyless.length, 10);
  for (const { type } of keyless) assert.ok(getNodeDefinition(type));
});

test("finds services by name and by what people call them", () => {
  assert.deepEqual(namesFor("  SLACK "), ["Slack"]);
  assert.deepEqual(namesFor("openai"), ["OpenRouter", "OpenAI"]);
  assert.deepEqual(namesFor("claude"), ["Anthropic"]);
  assert.deepEqual(namesFor("email"), ["Resend"]);
  assert.equal(findServices(saved, "github").keyless[0].name, "GitHub");
});

test("finds saved credentials and hides the others of that service", () => {
  const { groups, keyless } = findServices(saved, "support");
  const [slack] = groups[0].services;

  assert.equal(groups.length, 1);
  assert.deepEqual(
    slack.credentials.map(({ name }) => name),
    ["Support channel"],
  );
  assert.equal(slack.savedCount, 2);
  assert.equal(keyless.length, 0);
});

test("returns nothing for an unknown search", () => {
  const { groups, keyless } = findServices(saved, "zzzz");
  assert.equal(groups.length + keyless.length, 0);
});

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

test("no class name hides a double underscore that would become a space", () => {
  const root = path.resolve("src");
  const broken = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .filter((file) =>
      /\[[^\]"'`\s]*[a-z]__[a-z][^\]"'`]*\]:/.test(
        readFileSync(path.join(root, file), "utf8"),
      ),
    );
  assert.deepEqual(broken, []);
});

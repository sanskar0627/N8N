import assert from "node:assert/strict";
import { test } from "node:test";
import { withEdgeLabels } from "../src/features/editor/lib/edge-labels";
import { createEdge } from "../src/features/editor/lib/graph";

test("connections are read out with step names instead of IDs", () => {
  const names = new Map([
    ["a", "Is it urgent?"],
    ["b", "Alert the team"],
  ]);
  const [plain, branch] = withEdgeLabels(
    [createEdge("a", "b"), createEdge("a", "b", "yes")],
    names,
  );
  assert.equal(
    plain.ariaLabel,
    "Connection from Is it urgent? to Alert the team",
  );
  assert.equal(
    branch.ariaLabel,
    "Connection from Is it urgent? to Alert the team, when Yes",
  );
});

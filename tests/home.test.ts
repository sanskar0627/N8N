import assert from "node:assert/strict";
import { test } from "node:test";
import { isTriggerType } from "../src/features/editor/lib/node-definitions";
import { getAttentionItems } from "../src/features/home/lib/attention";
import { buildBoard, buildExampleBoard } from "../src/features/home/lib/board";
import {
  findExampleOrder,
  layOutBoard,
  pickShownBoard,
} from "../src/features/home/lib/board-layout";
import { getGreeting } from "../src/features/home/lib/greeting";
import { EXAMPLE_IDS, pickIdeas } from "../src/features/home/lib/ideas";
import {
  BUCKET_MS,
  getSuccessRate,
  getWindowStart,
  summarizeWeek,
} from "../src/features/home/lib/stats";
import { getUpcomingRuns } from "../src/features/home/lib/upcoming";
import { describeWeek } from "../src/features/home/lib/week-text";
import {
  findTemplates,
  TEMPLATE_GROUPS,
} from "../src/features/workflows/template-groups";
import {
  buildTemplateGraph,
  findWorkflowTemplate,
  GROUP_BY_TRIGGER,
  getTemplateSummaries,
  WORKFLOW_TEMPLATES,
} from "../src/features/workflows/templates";
import { NodeType } from "../src/generated/prisma/enums";

const NOW = Date.parse("2026-12-23T19:00:00Z");
const bucketAt = (iso: string) => Math.floor(Date.parse(iso) / BUCKET_MS);
const runs = (iso: string, succeeded: number, failed = 0) => ({
  bucket: bucketAt(iso),
  succeeded,
  failed,
  running: 0,
  totalMs: succeeded * 1000,
});

test("days follow the person's time zone", () => {
  const buckets = [
    runs("2026-12-23T18:45:00Z", 2),
    runs("2026-12-23T18:15:00Z", 3),
  ];
  const india = summarizeWeek(buckets, NOW, "Asia/Kolkata");
  assert.equal(india.days.at(-1)?.date, "2026-12-24");
  assert.equal(india.days.at(-1)?.succeeded, 2);
  assert.equal(india.days.at(-2)?.succeeded, 3);

  const london = summarizeWeek(buckets, NOW, "Europe/London");
  assert.equal(london.days.at(-1)?.succeeded, 5);
  assert.equal(
    getWindowStart(NOW, "Asia/Kolkata"),
    Date.parse("2026-12-17T18:30:00Z"),
  );
});

test("the numbers never look better than they are", () => {
  assert.equal(getSuccessRate(0, 0), null);
  assert.equal(getSuccessRate(999, 1), 99);
  assert.equal(getSuccessRate(1, 999), 1);
  assert.equal(getSuccessRate(3, 0), 100);

  const week = summarizeWeek([runs("2026-12-22T10:00:00Z", 4, 1)], NOW, "UTC");
  assert.deepEqual(
    [week.total, week.failed, week.successRate, week.averageMs],
    [5, 1, 80, 1000],
  );
  assert.equal(summarizeWeek([], NOW, "UTC").averageMs, null);
});

test("each workflow is listed once, most urgent problem first", () => {
  const position = { x: 0, y: 0 };
  const slack = {
    id: "s",
    type: "SLACK",
    position,
    data: { variableName: "a", content: "" },
  };
  const off = {
    id: "t",
    type: "SCHEDULE_TRIGGER",
    position,
    data: {
      schedule: {
        rule: { mode: "daily", time: "09:00" },
        timezone: "UTC",
        active: false,
        activatedAt: new Date(NOW).toISOString(),
      },
    },
  };
  const { items, moreCount } = getAttentionItems({
    failedRuns: [
      {
        executionId: "run",
        workflowId: "a",
        workflowName: "A",
        startedAt: new Date(NOW),
        error: null,
      },
    ],
    workflows: [
      { id: "d", name: "D", nodes: [off] },
      { id: "a", name: "A", nodes: [slack] },
      { id: "b", name: "B", nodes: [slack] },
      { id: "c", name: "C", nodes: [off] },
    ],
    pausedWorkflowIds: new Set(["c"]),
  });
  assert.deepEqual(
    items.map(({ id, kind }) => `${id}:${kind}`),
    ["a:failed", "c:paused", "b:setup", "d:off"],
  );
  assert.equal(items[0].href, "/executions/run");
  assert.equal(moreCount, 0);
});

test("coming up is sorted and skips schedules that are off or broken", () => {
  const row = (nodeId: string, schedule: unknown, isFeed = false) => ({
    nodeId,
    workflowId: nodeId,
    workflowName: nodeId,
    schedule,
    isFeed,
  });
  const saved = (time: string, active = true) => ({
    rule: { mode: "daily", time },
    timezone: "UTC",
    active,
    activatedAt: new Date(NOW).toISOString(),
  });
  const upcoming = getUpcomingRuns(
    [
      row("late", saved("18:00")),
      row("soon", saved("20:00")),
      row("off", saved("19:30", false)),
      row("broken", { rule: "x" }),
    ],
    NOW,
  );
  assert.deepEqual(
    upcoming.map(({ nodeId }) => nodeId),
    ["soon", "late"],
  );
  assert.equal(upcoming[0].at, Date.parse("2026-12-23T20:00:00Z"));
});

test("feeds are shown but never push out real schedules", () => {
  const row = (nodeId: string, rule: unknown, isFeed: boolean) => ({
    nodeId,
    workflowId: nodeId,
    workflowName: nodeId,
    isFeed,
    schedule: {
      rule,
      timezone: "UTC",
      active: true,
      activatedAt: new Date(NOW).toISOString(),
    },
  });
  const feed = { mode: "minutes", every: 15 };
  const upcoming = getUpcomingRuns(
    [
      ...["f1", "f2", "f3", "f4"].map((id) => row(id, feed, true)),
      row("daily", { mode: "daily", time: "09:00" }, false),
    ],
    NOW,
  );
  assert.deepEqual(
    upcoming.map(({ nodeId }) => nodeId),
    ["f1", "f2", "f3", "daily"],
  );
  assert.equal(upcoming[0].rule, "Checks its feed every 15 minutes");
});

test("a feed that can't be read needs attention", () => {
  const { items } = getAttentionItems({
    failedRuns: [],
    pausedWorkflowIds: new Set(),
    workflows: [
      {
        id: "a",
        name: "A",
        nodes: [
          {
            id: "r",
            type: "RSS_TRIGGER",
            position: { x: 0, y: 0 },
            data: {
              feedUrl: "https://example.com/feed",
              feedCheck: {
                checkedAt: new Date(NOW).toISOString(),
                problem: "The feed is gone.",
              },
              schedule: {
                rule: { mode: "minutes", every: 15 },
                timezone: "UTC",
                active: true,
                activatedAt: new Date(NOW).toISOString(),
              },
            },
          },
        ],
      },
    ],
  });
  assert.deepEqual(
    items.map(({ kind, text }) => [kind, text]),
    [["setup", "The feed is gone."]],
  );
});

test("templates for every trigger have a group", () => {
  const missing = Object.values(NodeType).filter(
    (type) => isTriggerType(type) && !GROUP_BY_TRIGGER[type],
  );
  assert.deepEqual(missing, []);
});

test("the greeting fits the hour where the person is", () => {
  assert.equal(
    getGreeting(NOW, "Asia/Kolkata", "Priya"),
    "Good evening, Priya",
  );
  assert.equal(getGreeting(NOW, "America/Los_Angeles", ""), "Good morning");
});

test("every template can be browsed and searched", () => {
  const summaries = getTemplateSummaries();
  assert.equal(summaries.length, WORKFLOW_TEMPLATES.length);
  const groups = new Set(TEMPLATE_GROUPS.map(({ id }) => id));
  assert.ok(summaries.every(({ group }) => groups.has(group)));

  const find = (search: string) =>
    findTemplates(summaries, { search, group: null }).map(({ id }) => id);
  assert.ok(find("telegram website").includes("website-down"));
  assert.deepEqual(find("zzz"), []);
  assert.ok(find("weather").includes("rain-alert"));
  assert.ok(find("telegram ai").includes("telegram-chatbot"));
  assert.ok(!find("telegram ai").includes("website-down"));
  const ready = summaries.filter(({ needs }) => needs.length === 0);
  assert.deepEqual(
    find("works right away"),
    ready.map(({ id }) => id),
  );
  assert.ok(
    findTemplates(summaries, { search: "", group: "payments" }).every(
      ({ group }) => group === "payments",
    ),
  );
});

test("suggestions are ready to run first and never repeat", () => {
  const summaries = getTemplateSummaries();
  assert.deepEqual(
    summaries.find(({ id }) => id === EXAMPLE_IDS[0])?.needs,
    [],
  );
  for (let day = 0; day < 40; day++) {
    const ideas = pickIdeas(summaries, [summaries[0].name], day);
    assert.equal(new Set(ideas.map(({ id }) => id)).size, 3);
    assert.ok(!ideas.some(({ id }) => id === summaries[0].id));
  }
});

const weatherBoard = (run: {
  status: "SUCCESS" | "FAILED" | "RUNNING";
  output: unknown;
}) => {
  const template = findWorkflowTemplate("exchange-rates");
  assert.ok(template);
  let count = 0;
  const { nodes, edges } = buildTemplateGraph(template, () => `n${count++}`);
  return buildBoard({
    id: "w",
    name: "Rates",
    updatedAt: new Date(NOW - 60_000),
    nodes,
    connections: edges.map(({ source, target, sourceHandle }) => ({
      id: `${source}-${target}`,
      workflowId: "w",
      fromNodeId: source,
      toNodeId: target,
      fromOutput: sourceHandle,
    })),
    run: {
      id: "r",
      workflowId: "w",
      startedAt: new Date(NOW),
      error: run.status === "FAILED" ? "The server did not answer" : null,
      ...run,
    },
  });
};

const nameOf = (index: number) => {
  const data = findWorkflowTemplate("exchange-rates")?.steps[index].data;
  return String(data?.variableName);
};

test("the board shows what every step did and what came out", () => {
  const board = weatherBoard({
    status: "SUCCESS",
    output: {
      [nameOf(1)]: {
        httpResponse: { data: { eur: 0.9 } },
        status: 200,
        ok: true,
      },
      [nameOf(2)]: { text: "A dollar is 0.90 euros" },
    },
  });
  assert.deepEqual(
    board.steps.map(({ status }) => status),
    ["success", "success", "success"],
  );
  assert.equal(board.steps[1].note, "eur 0.9");
  assert.equal(board.result?.text, "A dollar is 0.90 euros");
  assert.deepEqual(board.start, {});
  assert.equal(board.edges.length, 2);
});

test("the board shows where a run failed and hides keys", () => {
  const failed = weatherBoard({ status: "FAILED", output: {} });
  assert.deepEqual(
    failed.steps.map(({ status }) => status),
    ["success", "error", null],
  );
  assert.equal(failed.steps[1].note, "The server did not answer");
  assert.equal(failed.result, null);

  const secret = "sk-abcdefghijklmnop";
  const shown = weatherBoard({
    status: "SUCCESS",
    output: { [nameOf(2)]: { text: `The key is ${secret}` } },
  });
  assert.ok(shown.result);
  assert.ok(!JSON.stringify(shown).includes(secret));

  const running = weatherBoard({ status: "RUNNING", output: null });
  assert.ok(running.steps.every(({ status }) => status === null));
});

test("a workflow that works is shown before one that needs setup", () => {
  const ready = weatherBoard({ status: "SUCCESS", output: {} });
  const later = new Date(NOW + 60_000);
  const unfinished = {
    ...ready,
    id: "x",
    setup: "Add a key",
    updatedAt: later,
  };
  const running = weatherBoard({ status: "RUNNING", output: null });
  assert.equal(pickShownBoard([unfinished, ready])?.id, "w");
  assert.equal(
    pickShownBoard([ready, unfinished, running])?.run?.status,
    "RUNNING",
  );
  assert.equal(pickShownBoard([]), undefined);
});

test("every example draws inside the board and follows one path", () => {
  for (const id of EXAMPLE_IDS) {
    const template = findWorkflowTemplate(id);
    assert.ok(template, id);
    const example = buildExampleBoard(template, []);
    const { places, height } = layOutBoard(example.steps);
    for (const { x, y } of places.values()) {
      assert.ok(x > 0 && x < 100 && y >= 0 && y < height, id);
    }
    const { order, skipped } = findExampleOrder(example);
    assert.equal(order.length + skipped.size, example.steps.length);
    assert.equal(order[0], example.steps[0].id);
  }
});

test("the week is told in one sentence", () => {
  const tell = (succeeded: number, failed: number) =>
    describeWeek({
      total: succeeded + failed,
      succeeded,
      failed,
      averageMs: null,
    }).headline;
  assert.equal(tell(0, 0), "0 runs");
  assert.equal(tell(1, 0), "1 run, and it worked");
  assert.equal(tell(4, 0), "4 runs, and all of them worked");
  assert.equal(tell(4, 1), "5 runs, 1 failed");
});

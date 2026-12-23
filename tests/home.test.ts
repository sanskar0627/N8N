import assert from "node:assert/strict";
import { test } from "node:test";
import { isTriggerType } from "../src/features/editor/lib/node-definitions";
import { getAttentionItems } from "../src/features/home/lib/attention";
import { getGreeting } from "../src/features/home/lib/greeting";
import { pickIdeas, pickStarters } from "../src/features/home/lib/ideas";
import {
  BUCKET_MS,
  getSuccessRate,
  getWindowStart,
  summarizeWeek,
} from "../src/features/home/lib/stats";
import { getUpcomingRuns } from "../src/features/home/lib/upcoming";
import {
  findTemplates,
  TEMPLATE_GROUPS,
} from "../src/features/workflows/template-groups";
import {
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
  assert.deepEqual(pickStarters(summaries)[0].needs, []);
  for (let day = 0; day < 40; day++) {
    const ideas = pickIdeas(summaries, [summaries[0].name], day);
    assert.equal(new Set(ideas.map(({ id }) => id)).size, 3);
    assert.ok(!ideas.some(({ id }) => id === summaries[0].id));
  }
});

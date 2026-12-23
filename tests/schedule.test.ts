import assert from "node:assert/strict";
import test from "node:test";
import {
  describeRule,
  formatRun,
} from "../src/features/triggers/components/schedule-trigger/describe";
import {
  getCronProblem,
  type ScheduleRule,
  scheduleInputSchema,
  toCron,
} from "../src/features/triggers/components/schedule-trigger/schema";
import {
  buildScheduleData,
  getScheduleEventId,
} from "../src/features/triggers/components/schedule-trigger/utils";
import {
  getSmallestGapMinutes,
  parseCron,
} from "../src/features/triggers/lib/cron";
import {
  getLatestRunWithin,
  getNextRuns,
} from "../src/features/triggers/lib/next-run";
import {
  isScheduledSlot,
  SchedulePlanner,
} from "../src/features/triggers/lib/schedule-planner";

const at = (iso: string) => Date.parse(iso);
const next = (cron: string, zone: string, from: string, count = 1) =>
  getNextRuns(cron, zone, at(from), count).map((run) =>
    new Date(run).toISOString().slice(0, 16),
  );

test("reads cron fields, names, ranges and steps", () => {
  const fields = parseCron("5-20/5,40 */6 * jan,MAR mon-fri");
  assert.deepEqual(fields.minutes, [5, 10, 15, 20, 40]);
  assert.deepEqual(fields.hours, [0, 6, 12, 18]);
  assert.deepEqual(fields.months, [1, 3]);
  assert.deepEqual(fields.weekdays, [1, 2, 3, 4, 5]);
  assert.deepEqual(parseCron("0 0 * * 7").weekdays, [0]);
  for (const bad of [
    "",
    "* * * *",
    "60 * * * *",
    "* 24 * * *",
    "*/0 * * * *",
    "5- * * * *",
    "20-10 * * * *",
    "a * * * *",
    "1//2 * * * *",
    "* * 0 * *",
  ]) {
    assert.throws(() => parseCron(bad), bad);
  }
});

test("refuses schedules that run too often or never", () => {
  assert.equal(getSmallestGapMinutes(parseCron("0 9 * * *")), 1440);
  assert.equal(getSmallestGapMinutes(parseCron("58 * * * *")), 60);
  assert.equal(getSmallestGapMinutes(parseCron("0,58 1 * * *")), 58);
  assert.match(getCronProblem("* * * * *") ?? "", /at least 5 minutes/);
  assert.match(getCronProblem("0,58 * * * *") ?? "", /at least 5 minutes/);
  assert.match(getCronProblem("0,59 0,23 * * *") ?? "", /at least 5/);
  assert.match(getCronProblem("0 0 30 2 *") ?? "", /never/);
  assert.equal(getCronProblem("0 0 29 2 *"), null);
  assert.equal(getCronProblem("*/5 * * * *"), null);
});

test("finds the next runs in the chosen time zone", () => {
  assert.deepEqual(
    next("0 9 * * *", "Asia/Kolkata", "2026-12-23T03:30:00Z", 2),
    ["2026-12-24T03:30", "2026-12-25T03:30"],
  );
  assert.deepEqual(
    next("0 9 * * *", "Asia/Kolkata", "2026-12-23T03:29:59.999Z"),
    ["2026-12-23T03:30"],
  );
  assert.deepEqual(
    next("0 0 * * *", "Pacific/Kiritimati", "2026-01-01T09:00:00Z"),
    ["2026-01-01T10:00"],
  );
  assert.deepEqual(next("30 23 * * *", "Etc/GMT+12", "2026-01-01T12:00:00Z"), [
    "2026-01-02T11:30",
  ]);
  assert.deepEqual(next("0 9 * * 1-5", "UTC", "2026-12-25T10:00:00Z"), [
    "2026-12-28T09:00",
  ]);
  assert.deepEqual(next("0 9 L * *", "UTC", "2028-01-31T10:00:00Z", 2), [
    "2028-02-29T09:00",
    "2028-03-31T09:00",
  ]);
  assert.deepEqual(next("0 0 29 2 *", "UTC", "2096-03-01T00:00:00Z"), [
    "2104-02-29T00:00",
  ]);
});

test("a day of the month and a day of the week both count when both are set", () => {
  assert.deepEqual(next("0 0 13 * 5", "UTC", "2026-11-01T00:00:00Z", 4), [
    "2026-11-06T00:00",
    "2026-11-13T00:00",
    "2026-11-20T00:00",
    "2026-11-27T00:00",
  ]);
  assert.deepEqual(next("0 0 15 * 2", "UTC", "2026-12-09T00:00:00Z", 1), [
    "2026-12-15T00:00",
  ]);
});

test("keeps the local time when clocks change", () => {
  assert.deepEqual(
    next("0 9 * * *", "America/New_York", "2026-03-07T00:00:00Z", 3),
    ["2026-03-07T14:00", "2026-03-08T13:00", "2026-03-09T13:00"],
  );
  assert.deepEqual(
    next("0 9 * * *", "Europe/London", "2026-10-24T00:00:00Z", 3),
    ["2026-10-24T08:00", "2026-10-25T09:00", "2026-10-26T09:00"],
  );
});

test("a time skipped by the clock change runs right after it", () => {
  assert.deepEqual(
    next("30 2 * * *", "America/New_York", "2026-03-07T12:00:00Z", 2),
    ["2026-03-08T07:30", "2026-03-09T06:30"],
  );
});

test("a time that happens twice runs once", () => {
  assert.deepEqual(
    next("30 1 * * *", "America/New_York", "2026-10-31T12:00:00Z", 2),
    ["2026-11-01T05:30", "2026-11-02T06:30"],
  );
  assert.deepEqual(
    next("30 1 * * *", "America/New_York", "2026-11-01T05:45:00Z"),
    ["2026-11-02T06:30"],
  );
});

test("repeating schedules keep their pace through clock changes", () => {
  for (const [zone, from] of [
    ["America/New_York", "2026-11-01T04:00:00Z"],
    ["America/New_York", "2026-03-08T05:00:00Z"],
    ["Australia/Lord_Howe", "2026-04-04T13:00:00Z"],
  ]) {
    const runs = getNextRuns("*/30 * * * *", zone, at(from), 12);
    assert.deepEqual(
      runs.map((run) => (run - at(from)) / 60_000),
      runs.map((_, index) => (index + 1) * 30),
      zone,
    );
  }
});

test("a year of runs is always increasing and matches the clock", () => {
  for (const zone of ["America/Sao_Paulo", "Europe/Dublin", "Asia/Tehran"]) {
    const runs = getNextRuns(
      "15 6 * * *",
      zone,
      at("2026-01-01T00:00:00Z"),
      365,
    );
    assert.equal(runs.length, 365);
    for (const [index, run] of runs.entries()) {
      assert.equal(buildScheduleData(run, zone).schedule.time, "06:15");
      if (index > 0) assert.ok(run > runs[index - 1]);
    }
  }
});

test("turns friendly choices into runs and words", () => {
  const rules: [ScheduleRule, string, string][] = [
    [{ mode: "minutes", every: 15 }, "*/15 * * * *", "Every 15 minutes"],
    [{ mode: "hourly", minute: 5 }, "5 * * * *", "Every hour at 5 past"],
    [{ mode: "daily", time: "00:05" }, "5 0 * * *", "Every day at 12:05 AM"],
    [
      { mode: "weekdays", time: "13:00" },
      "0 13 * * 1-5",
      "Monday to Friday at 1:00 PM",
    ],
    [
      { mode: "weekly", time: "09:00", days: [1, 3] },
      "0 9 * * 1,3",
      "Every Mon, Wed at 9:00 AM",
    ],
    [
      { mode: "monthly", time: "09:00", day: 22 },
      "0 9 22 * *",
      "Monthly on the 22nd at 9:00 AM",
    ],
    [
      { mode: "monthly", time: "09:00", day: "last" },
      "0 9 L * *",
      "Monthly on the last day at 9:00 AM",
    ],
  ];
  for (const [rule, cron, words] of rules) {
    assert.equal(toCron(rule), cron);
    assert.equal(describeRule(rule), words);
  }
  assert.equal(
    formatRun(
      at("2026-12-24T03:30:00Z"),
      "Asia/Kolkata",
      at("2026-12-23T10:00:00Z"),
    ),
    "Tomorrow at 9:00 AM",
  );
  assert.equal(
    formatRun(
      at("2027-01-04T03:30:00Z"),
      "Asia/Kolkata",
      at("2026-12-23T10:00:00Z"),
    ),
    "Monday, January 4, 2027 at 9:00 AM",
  );
});

test("rejects unusable schedule settings", () => {
  const input = {
    rule: { mode: "daily", time: "09:00" },
    timezone: "Asia/Kolkata",
    active: true,
  };
  assert.equal(scheduleInputSchema.safeParse(input).success, true);
  for (const change of [
    { timezone: "Mars/Base" },
    { rule: { mode: "daily", time: "" } },
    { rule: { mode: "minutes", every: 1 } },
    { rule: { mode: "weekly", time: "09:00", days: [] } },
    { rule: { mode: "cron", cron: "* * * * *" } },
  ]) {
    assert.equal(
      scheduleInputSchema.safeParse({ ...input, ...change }).success,
      false,
    );
  }
});

test("describes the run for the next steps", () => {
  const slot = at("2026-12-23T20:00:00Z");
  assert.deepEqual(buildScheduleData(slot, "Asia/Kolkata"), {
    schedule: {
      date: "2026-12-24",
      time: "01:30",
      weekday: "Thursday",
      timezone: "Asia/Kolkata",
      timestamp: "2026-12-23T20:00:00.000Z",
    },
  });
  assert.equal(getScheduleEventId("n1", slot), "schedule-n1-2026-12-23T20:00Z");
});

const saved = (activatedAt: string, cron = "0 * * * *", active = true) => ({
  rule: { mode: "cron", cron },
  timezone: "UTC",
  active,
  activatedAt,
});

test("after downtime only the latest recent run is made up", () => {
  const now = at("2026-12-23T10:12:00Z");
  assert.equal(
    getLatestRunWithin("*/5 * * * *", "UTC", now, 15 * 60_000),
    at("2026-12-23T10:10:00Z"),
  );
  const old = saved("2026-12-01T00:00:00.000Z");
  assert.deepEqual(
    new SchedulePlanner().replaceAll([{ nodeId: "a", schedule: old }], now),
    [{ nodeId: "a", slot: at("2026-12-23T10:00:00Z") }],
  );
  assert.deepEqual(
    new SchedulePlanner().replaceAll(
      [{ nodeId: "a", schedule: old }],
      at("2026-12-23T10:20:00Z"),
    ),
    [],
  );
  const justSaved = saved("2026-12-23T10:05:00.000Z");
  assert.deepEqual(
    new SchedulePlanner().replaceAll(
      [{ nodeId: "a", schedule: justSaved }],
      now,
    ),
    [],
  );
});

test("the planner hands out each slot once and follows changes", () => {
  const planner = new SchedulePlanner();
  const rows = [
    { nodeId: "a", schedule: saved("2026-12-23T10:05:00.000Z") },
    {
      nodeId: "off",
      schedule: saved("2026-12-23T10:05:00.000Z", "0 * * * *", false),
    },
    { nodeId: "broken", schedule: { rule: "?" } },
  ];
  planner.replaceAll(rows, at("2026-12-23T10:06:00Z"));
  assert.equal(planner.size, 1);
  assert.equal(planner.getNextAt(), at("2026-12-23T11:00:00Z"));
  assert.deepEqual(planner.takeDue(at("2026-12-23T10:59:59Z")), []);
  const due = [{ nodeId: "a", slot: at("2026-12-23T11:00:00Z") }];
  assert.deepEqual(planner.takeDue(at("2026-12-23T11:00:00Z")), due);
  assert.deepEqual(planner.takeDue(at("2026-12-23T11:00:01Z")), []);
  assert.deepEqual(planner.replaceAll(rows, at("2026-12-23T11:01:00Z")), []);
  assert.deepEqual(planner.takeDue(at("2026-12-23T15:30:00Z")), []);
  assert.equal(planner.getNextAt(), at("2026-12-23T16:00:00Z"));
  planner.replaceAll([], at("2026-12-23T15:31:00Z"));
  assert.equal(planner.getNextAt(), null);
});

test("a slot only counts while the schedule still has it", () => {
  const slot = at("2026-12-23T11:00:00Z");
  const activated = "2026-12-23T10:05:00.000Z";
  assert.equal(isScheduledSlot(saved(activated), slot), true);
  assert.equal(isScheduledSlot(saved(activated, "5 * * * *"), slot), false);
  assert.equal(
    isScheduledSlot(saved(activated, "0 * * * *", false), slot),
    false,
  );
  assert.equal(isScheduledSlot(saved("2026-12-23T11:00:30.000Z"), slot), false);
  assert.equal(isScheduledSlot(undefined, slot), false);
});

test("planning thousands of schedules is quick", () => {
  const rows = Array.from({ length: 2_000 }, (_, index) => ({
    nodeId: `n${index}`,
    schedule: {
      ...saved("2026-12-01T00:00:00.000Z", `${index % 60} ${index % 24} * * *`),
      timezone: index % 2 ? "America/New_York" : "Asia/Kolkata",
    },
  }));
  const started = performance.now();
  new SchedulePlanner().replaceAll(rows, at("2026-12-23T10:12:00Z"));
  assert.ok(performance.now() - started < 3_000);
});

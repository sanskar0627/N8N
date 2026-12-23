import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { getSetupProblem } from "../src/features/editor/lib/node-catalog";
import { airtableExecutor } from "../src/features/executions/components/airtable/executor";
import {
  readAirtableFields,
  toAirtableValue,
} from "../src/features/executions/components/airtable/fields";
import { airtableFormSchema } from "../src/features/executions/components/airtable/schema";
import { readRepo } from "../src/features/executions/components/github-issue/config";
import { githubIssueExecutor } from "../src/features/executions/components/github-issue/executor";
import { githubIssueFormSchema } from "../src/features/executions/components/github-issue/schema";
import { notionExecutor } from "../src/features/executions/components/notion/executor";
import {
  readNotionFields,
  toNotionBlocks,
  toNotionValue,
} from "../src/features/executions/components/notion/fields";
import { notionFormSchema } from "../src/features/executions/components/notion/schema";
import {
  listAirtableBases,
  listAirtableTables,
} from "../src/features/executions/lib/airtable";
import { listGithubRepos } from "../src/features/executions/lib/github";
import {
  getNotionDatabaseFields,
  listNotionDatabases,
} from "../src/features/executions/lib/notion";
import {
  parseDate,
  parseYesNo,
} from "../src/features/executions/lib/plain-values";
import { redactSecretsInText } from "../src/features/executions/lib/redact-execution-output";
import { mergeServiceFields } from "../src/features/executions/lib/step-fields";
import { summarizeStepValue } from "../src/features/executions/lib/step-summary";
import { NodeType } from "../src/generated/prisma/enums";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

type Call = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
};

const stubFetch = (...responses: Array<() => Response>) => {
  const calls: Call[] = [];
  globalThis.fetch = async (input, init = {}) => {
    calls.push({
      url: String(input),
      method: init.method ?? "GET",
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : {},
    });
    return responses[Math.min(calls.length, responses.length) - 1]();
  };
  return calls;
};

const json =
  (body: unknown, status = 200, headers = {}) =>
  () =>
    Response.json(body, { status, headers });

const broken = (code?: string) => () => {
  throw new TypeError("fetch failed", {
    cause: Object.assign(new Error("x"), { code }),
  });
};

const run = (
  executor: (params: never) => Promise<Record<string, unknown>>,
  data: Record<string, unknown>,
  context: Record<string, unknown> = {},
) =>
  executor({
    data: { variableName: "out", accessToken: "token", ...data },
    nodeId: "n",
    workflowId: "w",
    userId: "u",
    context,
    step: { run: async (_id: string, fn: () => unknown) => await fn() },
  } as never);

const issue = { repo: "octo/shop", title: "Bug: {{form.what}}" };
const DATABASE = "1f0a1b2c-0000-4000-8000-000000000001";
const page = {
  dataSourceId: DATABASE,
  fields: [{ id: "title", name: "Name", type: "title", value: "{{who}}" }],
};
const record = {
  baseId: "appSalesBase00001",
  tableId: "tblOrders00000001",
  fields: [
    { id: "fld1", name: "Customer", type: "singleLineText", value: "{{who}}" },
  ],
};

test("a prefilled page name lands in the title, whatever it is called", () => {
  const { fields, removed } = mergeServiceFields(
    [{ id: "", name: "Name", type: "title", value: "{{rss.title}}" }],
    [
      { id: "t", name: "Article", type: "title", hint: "" },
      { id: "u", name: "Link", type: "url", hint: "" },
    ],
  );
  assert.deepEqual(
    fields.map(({ name, value }) => [name, value]),
    [
      ["Article", "{{rss.title}}"],
      ["Link", ""],
    ],
  );
  assert.deepEqual(removed, []);
});

test("GitHub gets the issue with its labels", async () => {
  const calls = stubFetch(
    json(
      {
        number: 7,
        html_url: "https://github.com/octo/shop/issues/7",
        labels: [{ name: "bug" }],
      },
      201,
    ),
  );
  const output = await run(
    githubIssueExecutor,
    { ...issue, content: "Seen by {{form.who}}", labels: "bug, , urgent,bug" },
    { form: { what: "Save\nfails", who: "Ada" } },
  );
  assert.equal(calls[0].url, "https://api.github.com/repos/octo/shop/issues");
  assert.equal(calls[0].headers.Authorization, "Bearer token");
  assert.deepEqual(calls[0].body, {
    title: "Bug: Save fails",
    body: "Seen by Ada",
    labels: ["bug", "urgent"],
  });
  assert.deepEqual(output.out, {
    issueUrl: "https://github.com/octo/shop/issues/7",
    issueNumber: 7,
    issueTitle: "Bug: Save fails",
    issueRepo: "octo/shop",
    issueLabels: ["bug"],
  });
  assert.equal(
    summarizeStepValue(NodeType.GITHUB_ISSUE, output.out),
    "Created issue #7: Bug: Save fails",
  );
});

test("repositories are read from names and links, and nothing else", () => {
  assert.equal(readRepo(" octo/shop "), "octo/shop");
  assert.equal(
    readRepo("https://github.com/octo/shop.js/issues?q=1"),
    "octo/shop.js",
  );
  assert.equal(readRepo("https://github.com/octo/shop.git"), "octo/shop");
  for (const value of ["octo", "octo/..", "../user", "a b/c", "", "o/r%2F"]) {
    assert.equal(readRepo(value), null, value);
  }
});

test("a create that may have worked is never sent twice", async () => {
  const cases = [
    { executor: githubIssueExecutor, data: issue, place: /check octo\/shop/ },
    { executor: notionExecutor, data: page, place: /check the database/ },
    { executor: airtableExecutor, data: record, place: /check the table/ },
  ];
  const context = { who: "Ada", form: { what: "x" } };
  for (const { executor, data, place } of cases) {
    for (const reply of [
      broken("ECONNRESET"),
      broken(),
      json({}, 502),
      json({}, 500),
    ]) {
      const calls = stubFetch(reply);
      await assert.rejects(run(executor, data, context), (error: Error) => {
        assert.match(error.message, /did not confirm/);
        assert.match(error.message, /may be there already/);
        assert.match(error.message, place);
        return true;
      });
      assert.equal(calls.length, 1);
    }

    const offline = stubFetch(broken("ENOTFOUND"));
    await assert.rejects(run(executor, data, context), /nothing was created/);
    assert.equal(offline.length, 1);

    const limited = stubFetch(
      json({}, 429, { "retry-after": "0.01" }),
      json({ id: "x", number: 1, html_url: "u", url: "u" }),
    );
    await run(executor, data, context);
    assert.equal(limited.length, 2);
  }
});

test("GitHub failures say how to fix them", async () => {
  const cases: Array<[number, string, RegExp]> = [
    [401, "Bad credentials", /did not accept the token/],
    [403, "Resource not accessible by personal access token", /Read and write/],
    [403, "You have exceeded a secondary rate limit", /limiting/],
    [404, "Not Found", /can't find octo\/shop/],
    [410, "Issues has been disabled in this repository.", /turned off/],
    [307, "Moved", /renamed or moved/],
    [422, "Validation Failed", /did not accept the issue/],
  ];
  for (const [status, message, expected] of cases) {
    stubFetch(json({ message }, status));
    await assert.rejects(run(githubIssueExecutor, issue), expected);
  }
  const calls = stubFetch(json({}));
  await assert.rejects(
    run(githubIssueExecutor, { ...issue, title: "{{gone}}" }),
    /title is empty\. No value for \{\{gone\}\}/,
  );
  await assert.rejects(
    run(githubIssueExecutor, { ...issue, repo: "{{gone}}" }),
    /owner\/name/,
  );
  assert.equal(calls.length, 0);
});

test("lists repositories that can take issues, page by page", async () => {
  const entry = (full_name: string, rest = {}) => ({
    full_name,
    private: false,
    has_issues: true,
    ...rest,
  });
  const calls = stubFetch(
    json([
      ...Array.from({ length: 98 }, (_, index) => entry(`o/r${index}`)),
      entry("o/old", { archived: true }),
      entry("o/quiet", { has_issues: false }),
    ]),
    json([entry("o/last", { private: true })]),
  );
  const { repos, hasMore } = await listGithubRepos("token");
  assert.equal(repos.length, 99);
  assert.deepEqual(repos.at(-1), { name: "o/last", isPrivate: true });
  assert.equal(hasMore, false);
  assert.match(calls[1].url, /page=2$/);
});

test("Notion gets a value in the form each property needs", async () => {
  const calls = stubFetch(json({ id: "p1", url: "https://notion.so/p1" }));
  const field = (name: string, type: string, value: string) => ({
    id: name,
    name,
    type,
    value,
  });
  const output = await run(
    notionExecutor,
    {
      ...page,
      content: "Hello\nthere\n\n\nBye",
      fields: [
        ...page.fields,
        field("Total", "number", "1,250.5"),
        field("Priority", "select", "High"),
        field("State", "status", "New"),
        field("Tags", "multi_select", "a, b,a"),
        field("Urgent", "checkbox", "yes"),
        field("Due", "date", "2026-01-31"),
        field("Site", "url", "https://a.dev"),
        field("Mail", "email", "a@b.dev"),
        field("Note", "rich_text", "{{empty}}"),
      ],
    },
    { who: "Ada", empty: "" },
  );
  assert.equal(calls[0].url, "https://api.notion.com/v1/pages");
  assert.equal(calls[0].headers["Notion-Version"], "2026-03-11");
  const text = (content: string) => [{ type: "text", text: { content } }];
  assert.deepEqual(calls[0].body, {
    parent: { type: "data_source_id", data_source_id: DATABASE },
    properties: {
      Name: { title: text("Ada") },
      Total: { number: 1250.5 },
      Priority: { select: { name: "High" } },
      State: { status: { name: "New" } },
      Tags: { multi_select: [{ name: "a" }, { name: "b" }] },
      Urgent: { checkbox: true },
      Due: { date: { start: "2026-01-31" } },
      Site: { url: "https://a.dev" },
      Mail: { email: "a@b.dev" },
    },
    children: ["Hello\nthere", "Bye"].map((content) => ({
      object: "block",
      type: "paragraph",
      paragraph: { rich_text: text(content) },
    })),
  });
  assert.deepEqual(output.out, {
    pageUrl: "https://notion.so/p1",
    pageTitle: "Ada",
    pageId: "p1",
  });
});

test("Notion stays inside its size limits", () => {
  const long = toNotionValue(
    { name: "a", type: "rich_text" },
    "😀".repeat(2_500),
  ).rich_text as { text: { content: string } }[];
  assert.equal(long.map(({ text }) => text.content).join("").length, 5_000);
  for (const { text } of long) {
    assert.ok(text.content.length <= 2_000 && text.content.isWellFormed());
  }
  const blocks = toNotionBlocks(
    Array.from({ length: 150 }, (_, index) => `p${index}`).join("\n\n"),
  );
  assert.equal(blocks.length, 100);
  assert.match(
    blocks[99].paragraph.rich_text[0].text.content,
    /^p99\n\np100[\s\S]*p149$/,
  );
  assert.deepEqual(toNotionBlocks(" \n\n "), []);
});

test("Notion problems are explained before and after sending", async () => {
  const calls = stubFetch(json({}));
  const withField = (type: string, value: string) => ({
    ...page,
    fields: [...page.fields, { id: "x", name: "Due", type, value }],
  });
  const context = { who: "Ada" };
  await assert.rejects(
    run(notionExecutor, withField("date", "soon"), context),
    /"Due" needs a date such as 2026-01-31, but got "soon"/,
  );
  await assert.rejects(
    run(notionExecutor, withField("number", "12 USD"), context),
    /needs a number/,
  );
  await assert.rejects(
    run(notionExecutor, withField("checkbox", "maybe"), context),
    /needs yes or no/,
  );
  await assert.rejects(
    run(notionExecutor, page),
    /page name is empty\. No value for \{\{who\}\}/,
  );
  await assert.rejects(
    run(notionExecutor, { ...page, dataSourceId: "../users" }, context),
    /Choose a database/,
  );
  assert.equal(calls.length, 0);

  const cases: Array<[number, string, string, RegExp]> = [
    [401, "unauthorized", "x", /did not accept the token/],
    [403, "restricted_resource", "x", /Insert content/],
    [404, "object_not_found", "x", /isn't shared.*•••.*Connections/],
    [400, "validation_error", "Due is not a property that exists.", /changed/],
    [409, "conflict_error", "x", /did not add the page/],
  ];
  for (const [status, code, message, expected] of cases) {
    stubFetch(json({ code, message }, status));
    await assert.rejects(run(notionExecutor, page, context), expected);
  }
});

test("reads Notion databases and their fields", async () => {
  const calls = stubFetch(
    json({
      results: [
        { object: "data_source", id: "a", title: [{ plain_text: "Tasks" }] },
        { object: "data_source", id: "b", title: [] },
        { object: "data_source", id: "c", title: [], in_trash: true },
        { object: "page", id: "d" },
      ],
      has_more: true,
      next_cursor: "next",
    }),
    json({ results: [], has_more: false }),
  );
  assert.deepEqual(await listNotionDatabases("token"), {
    databases: [
      { id: "a", name: "Tasks" },
      { id: "b", name: "Untitled database" },
    ],
    hasMore: false,
  });
  assert.deepEqual(calls[0].body.filter, {
    property: "object",
    value: "data_source",
  });
  assert.equal(calls[1].body.start_cursor, "next");

  const { fields, unsupported } = readNotionFields({
    State: {
      id: "s",
      name: "State",
      type: "status",
      status: { options: [{ name: "New" }, { name: "Done" }] },
    },
    Owner: { id: "o", name: "Owner", type: "people" },
    Zed: { id: "title", name: "Zed", type: "title" },
  });
  assert.deepEqual(
    fields.map(({ name, isRequired }) => [name, isRequired ?? false]),
    [
      ["Zed", true],
      ["State", false],
    ],
  );
  assert.equal(fields[1].hint, "One of: New, Done");
  assert.deepEqual(unsupported, ["Owner"]);

  stubFetch(json({ code: "object_not_found" }, 404));
  await assert.rejects(
    getNotionDatabaseFields("token", DATABASE),
    /isn't shared/,
  );
});

test("Airtable gets typed values and may create new choices", async () => {
  const calls = stubFetch(json({ id: "rec1", fields: {} }));
  const field = (id: string, type: string, value: string) => ({
    id,
    name: id,
    type,
    value,
  });
  const output = await run(
    airtableExecutor,
    {
      ...record,
      fields: [
        ...record.fields,
        field("total", "currency", "25.50"),
        field("share", "percent", "50%"),
        field("tags", "multipleSelects", "VIP, New"),
        field("paid", "checkbox", "no"),
        field("day", "date", "2026-01-31T10:00:00Z"),
        field("skip", "number", " "),
        { id: "", name: " Typed by hand ", type: "", value: "7" },
      ],
    },
    { who: "Ada" },
  );
  assert.equal(
    calls[0].url,
    "https://api.airtable.com/v0/appSalesBase00001/tblOrders00000001",
  );
  assert.deepEqual(calls[0].body, {
    fields: {
      fld1: "Ada",
      total: 25.5,
      share: 0.5,
      tags: ["VIP", "New"],
      paid: false,
      day: "2026-01-31",
      "Typed by hand": "7",
    },
    typecast: true,
  });
  assert.deepEqual(output.out, {
    recordUrl: "https://airtable.com/appSalesBase00001/tblOrders00000001/rec1",
    recordId: "rec1",
  });
  assert.throws(
    () => toAirtableValue({ name: "Total", type: "number" }, "a lot"),
    /"Total" needs a number, but got "a lot"/,
  );
});

test("Airtable problems are explained and paths stay inside the base", async () => {
  const context = { who: "Ada" };
  stubFetch(
    json({ error: { type: "INVALID_PERMISSIONS_OR_MODEL_NOT_FOUND" } }, 403),
  );
  await assert.rejects(
    run(airtableExecutor, record, context),
    /data\.records:write/,
  );
  stubFetch(
    json(
      {
        error: {
          type: "UNKNOWN_FIELD_NAME",
          message: 'Unknown field name: "Total"',
        },
      },
      422,
    ),
  );
  await assert.rejects(
    run(airtableExecutor, record, context),
    /doesn't have one of these fields.*Total/,
  );

  const calls = stubFetch(json({ id: "rec1" }));
  await run(airtableExecutor, { ...record, tableId: "My/../Table" }, context);
  assert.match(calls[0].url, /\/My%2F\.\.%2FTable$/);
  for (const bad of [{ tableId: ".." }, { baseId: "app../x" }]) {
    await assert.rejects(
      run(airtableExecutor, { ...record, ...bad }, context),
      /Choose a base and a table/,
    );
  }
  await assert.rejects(run(airtableExecutor, record), /All fields are empty/);
  assert.equal(calls.length, 1);
});

test("lists Airtable bases and tables, or says which scope is missing", async () => {
  stubFetch(
    json({
      bases: [
        { id: "appSalesBase00001", name: "Sales", permissionLevel: "create" },
        { id: "appArchive0000001", name: "Old", permissionLevel: "read" },
      ],
    }),
  );
  assert.deepEqual(await listAirtableBases("token"), [
    { id: "appSalesBase00001", name: "Sales" },
  ]);
  stubFetch(json({ error: { type: "INVALID_PERMISSIONS" } }, 403));
  await assert.rejects(
    listAirtableTables("token", "appSalesBase00001"),
    /schema\.bases:read/,
  );
  const table = readAirtableFields({
    primaryFieldId: "b",
    fields: [
      { id: "a", name: "Nr", type: "autoNumber" },
      { id: "c", name: "Total", type: "number" },
      { id: "b", name: "Name", type: "singleLineText" },
    ],
  });
  assert.deepEqual(
    table.fields.map(({ name }) => name),
    ["Name", "Total"],
  );
  assert.deepEqual(table.unsupported, ["Nr"]);
});

test("saved values follow a renamed field and drop a deleted one", () => {
  const known = [
    { id: "1", name: "New name", type: "url", hint: "" },
    { id: "2", name: "Typed", type: "number", hint: "" },
    { id: "3", name: "Fresh", type: "email", hint: "" },
  ];
  const { fields, removed } = mergeServiceFields(
    [
      { id: "1", name: "Old name", type: "rich_text", value: "a" },
      { id: "", name: "Typed", type: "", value: "b" },
      { id: "9", name: "Gone", type: "url", value: "c" },
    ],
    known,
  );
  assert.deepEqual(
    fields.map(({ name, type, value }) => [name, type, value]),
    [
      ["New name", "url", "a"],
      ["Typed", "number", "b"],
      ["Fresh", "email", ""],
    ],
  );
  assert.deepEqual(
    removed.map(({ name }) => name),
    ["Gone"],
  );
});

test("understands dates and yes or no, and refuses guesses", () => {
  assert.equal(parseDate("2026-01-31"), "2026-01-31");
  assert.equal(parseDate("2026-01-31 09:30"), "2026-01-31T09:30");
  assert.equal(
    parseDate("2026-01-31T09:30:00.000Z"),
    "2026-01-31T09:30:00.000Z",
  );
  assert.equal(parseDate("December 23, 2026"), "2026-12-23");
  assert.equal(
    parseDate("Wed, 23 Dec 2026 10:00:00 GMT"),
    "2026-12-23T10:00:00.000Z",
  );
  for (const value of ["2026-02-30", "01/02/2026", "tomorrow", "2026", ""]) {
    assert.equal(parseDate(value), null, value);
  }
  assert.equal(parseYesNo(" Yes "), true);
  assert.equal(parseYesNo("OFF"), false);
  assert.equal(parseYesNo("perhaps"), null);
});

test("the canvas and the forms ask for what is missing", () => {
  const credential = { credentialId: "c", variableName: "x" };
  const cases: Array<[NodeType, Record<string, unknown>, string | null]> = [
    [NodeType.NOTION, {}, "Add a credential"],
    [NodeType.NOTION, credential, "Choose a database"],
    [
      NodeType.NOTION,
      { ...credential, dataSourceId: "d" },
      "Add a name for the page",
    ],
    [NodeType.NOTION, { ...credential, ...page }, null],
    [NodeType.GITHUB_ISSUE, credential, "Choose a repository"],
    [NodeType.GITHUB_ISSUE, { ...credential, repo: "a/b" }, "Add a title"],
    [NodeType.AIRTABLE, credential, "Choose a table"],
    [NodeType.AIRTABLE, { ...credential, ...record }, null],
  ];
  for (const [type, data, problem] of cases) {
    assert.equal(getSetupProblem(type, data), problem);
  }

  assert.equal(
    githubIssueFormSchema.parse({
      ...credential,
      ...issue,
      repo: "https://github.com/octo/shop",
      content: "",
      labels: "",
    }).repo,
    "octo/shop",
  );
  const paths = (result: { error?: { issues: { path: PropertyKey[] }[] } }) =>
    result.error?.issues.map(({ path }) => path.join("."));
  assert.deepEqual(
    paths(
      notionFormSchema.safeParse({
        ...credential,
        ...page,
        databaseName: "",
        content: "",
        fields: [{ ...page.fields[0], value: " " }],
      }),
    ),
    ["fields.0.value"],
  );
  assert.deepEqual(
    paths(
      airtableFormSchema.safeParse({
        ...credential,
        ...record,
        tableName: "",
        fields: [
          { id: "", name: "", type: "", value: "x" },
          { id: "", name: "A", type: "", value: "{{b" },
        ],
      }),
    ),
    ["fields.1.value", "fields.0.name"],
  );
});

test("work app tokens never show up in results", () => {
  for (const token of [
    `github_pat_${"A1_".repeat(20)}`,
    `ntn_${"a1".repeat(20)}`,
    `patAbCdEfGhIjKlMn.${"0a".repeat(32)}`,
  ]) {
    assert.equal(redactSecretsInText(`x ${token} y`), "x [redacted] y");
  }
});

test("very long values are read without freezing the server", () => {
  const startedAt = performance.now();
  assert.equal(parseDate(`1 Jan 2026 ${"(Z".repeat(100_000)}`), null);
  assert.equal(toNotionBlocks(`a${" ".repeat(99_000)}b`).length, 1);
  assert.ok(performance.now() - startedAt < 500);
});

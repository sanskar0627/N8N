import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as download from "../src/app/(public)/automations/[slug]/download/route";
import * as automationPage from "../src/app/(public)/automations/[slug]/page";
import * as automationsPage from "../src/app/(public)/automations/page";
import * as integrationPage from "../src/app/(public)/integrations/[slug]/page";
import * as integrationsPage from "../src/app/(public)/integrations/page";
import * as comparisonPage from "../src/app/(public)/n8n-alternative/page";
import * as overviewPage from "../src/app/(public)/workflow-automation/page";
import {
  FREE_RUN_HISTORY_DAYS,
  FREE_SCHEDULE_LIMIT,
  FREE_WORKFLOW_LIMIT,
} from "../src/config/constants";
import {
  automationContent,
  automations,
  getDownloadPath,
} from "../src/features/public/automations/library";
import { PublicShell } from "../src/features/public/components/public-shell";
import { integrations } from "../src/features/public/integrations/library";
import { publicPages } from "../src/features/public/pages";
import { getWorkflowFileName } from "../src/features/workflows/lib/workflow-file";
import { readWorkflowFile } from "../src/features/workflows/server/workflow-file";
import {
  buildTemplateGraph,
  WORKFLOW_TEMPLATES,
} from "../src/features/workflows/templates";

type Rendered = { path: string; metadata: Metadata; html: string };

const render = (node: ReactNode) =>
  renderToStaticMarkup(PublicShell({ children: node }));

const renderSlugs = async (
  page: typeof automationPage | typeof integrationPage,
  base: string,
): Promise<Rendered[]> =>
  Promise.all(
    page.generateStaticParams().map(async ({ slug }) => {
      const params = Promise.resolve({ slug });
      return {
        path: `${base}/${slug}`,
        metadata: await page.generateMetadata({ params }),
        html: render(await page.default({ params })),
      };
    }),
  );

const pages: Promise<Rendered[]> = Promise.all([
  renderSlugs(automationPage, "/automations"),
  renderSlugs(integrationPage, "/integrations"),
]).then((groups) => [
  ...groups.flat(),
  ...[
    { path: "/workflow-automation", page: overviewPage },
    { path: "/automations", page: automationsPage },
    { path: "/integrations", page: integrationsPage },
    { path: "/n8n-alternative", page: comparisonPage },
  ].map(({ path, page }) => ({
    path,
    metadata: page.metadata,
    html: render(page.default()),
  })),
]);

const toText = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ");

const OTHER_PATHS = ["/architecture", "/signup", "/login", "/privacy"];

test("every new page is listed once and rendered", async () => {
  const listed = publicPages.map(({ path }) => path);
  assert.equal(new Set(listed).size, listed.length);
  assert.deepEqual(
    [...(await pages).map(({ path }) => path), ...OTHER_PATHS].sort(),
    [...listed].sort(),
  );
  for (const { updatedAt } of publicPages) {
    assert.match(updatedAt, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test("titles, descriptions and headings are unique and fit in a result", async () => {
  const seen = new Set<string>();
  for (const { path, metadata, html } of await pages) {
    const { description, alternates } = metadata;
    const title = (metadata.title as { absolute: string }).absolute;
    assert.match(title, /M9M/);
    const headings = [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)];
    assert.equal(headings.length, 1, `${path} needs one h1`);
    assert.equal(alternates?.canonical, path);
    assert.ok(title.length <= 62, `${title}`);
    assert.ok(
      description && description.length >= 100 && description.length <= 165,
      `${path}: ${description?.length}`,
    );
    for (const value of [
      `title ${title}`,
      `description ${description}`,
      `h1 ${toText(headings[0][1])}`,
    ]) {
      assert.ok(!seen.has(value), value);
      seen.add(value);
    }
  }
});

test("headings do not skip a level", async () => {
  for (const { path, html } of await pages) {
    const levels = [...html.matchAll(/<h([1-6])/g)].map(([, level]) =>
      Number(level),
    );
    levels.reduce((previous, level) => {
      assert.ok(level <= previous + 1, `${path}: h${previous} to h${level}`);
      return level;
    }, 0);
  }
});

test("every link inside the site leads to a page", async () => {
  const known = new Set([
    ...publicPages.map(({ path }) => path),
    ...automations.map(({ slug }) => getDownloadPath(slug)),
  ]);
  const linked = new Set<string>();
  for (const { path, html } of await pages) {
    for (const [, href] of html.matchAll(/<a [^>]*href="([^"]+)"/g)) {
      if (href === "#content") continue;
      if (/^https:\/\//.test(href)) continue;
      assert.ok(known.has(href), `${path} links to ${href}`);
      if (href !== path) linked.add(href);
    }
    for (const [, source] of html.matchAll(/<img [^>]*src="([^"]+)"/g)) {
      const file = new URL(source, "https://m9m.test").searchParams.get("url");
      assert.ok(existsSync(`public${file ?? source}`), source);
    }
  }
  for (const { path } of await pages) {
    assert.ok(linked.has(path), `nothing links to ${path}`);
  }
});

test("each automation explains every step of its workflow", () => {
  const ids = new Set(WORKFLOW_TEMPLATES.map(({ id }) => id));
  for (const id of Object.keys(automationContent)) assert.ok(ids.has(id), id);
  assert.equal(automations.length, Object.keys(automationContent).length);
  assert.equal(
    new Set(automations.map(({ slug }) => slug)).size,
    automations.length,
  );

  for (const automation of automations) {
    const { template, slug, stepNotes, related } = automation;
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.deepEqual(
      Object.keys(stepNotes).sort(),
      template.steps.map(({ id }) => id).sort(),
      slug,
    );
    assert.ok(automation.changes.length >= 1 && automation.changes.length <= 2);
    assert.ok(automation.whenToUse.length >= 2 && automation.tryIt.length > 40);
    assert.equal(new Set(related).size, 3);
    assert.ok(!related.includes(template.id));
    for (const id of related) assert.ok(id in automationContent, id);
  }
});

test("each integration links only to guides that exist", () => {
  const slugs = integrations.map(({ slug }) => slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const { slug, related } of integrations) {
    assert.ok(!related.includes(slug));
    for (const other of related) assert.ok(slugs.includes(other), other);
  }
});

test("pages have their own text and no long dashes", async () => {
  const sentences = new Map<string, string>();
  for (const automation of automations) {
    const own = [
      automation.answer,
      automation.tryIt,
      ...automation.whenToUse,
      ...automation.goodToKnow,
      ...Object.values(automation.stepNotes).filter((note) => note.length > 60),
    ];
    for (const sentence of own) {
      const other = sentences.get(sentence);
      assert.ok(!other, `${automation.slug} repeats ${other}: ${sentence}`);
      sentences.set(sentence, automation.slug);
    }
  }
  for (const { path, html } of await pages) {
    assert.doesNotMatch(toText(html), /[—–]/, path);
  }
});

test("key names and the Stripe setup are written correctly", async () => {
  for (const { path, html } of await pages) {
    const text = toText(html);
    assert.doesNotMatch(text, /aPI/, path);
    if (/\/stripe/.test(path)) {
      assert.match(text, /Snapshot as the payload format/, path);
    }
  }
});

test("the free plan is described with the real limits", async () => {
  const facts = `${FREE_WORKFLOW_LIMIT} workflows, ${FREE_SCHEDULE_LIMIT} active schedules and ${FREE_RUN_HISTORY_DAYS} days of run history`;
  for (const { path, html } of await pages) {
    const text = toText(html);
    if (["/workflow-automation", "/n8n-alternative"].includes(path)) {
      assert.ok(text.includes(facts), path);
    }
    assert.doesNotMatch(text, /Pro plan|upgrade to Pro|best tool|#1\b/i, path);
  }
});

test("the comparison names its sources and its limits", async () => {
  const html = (await pages).find(
    ({ path }) => path === "/n8n-alternative",
  )?.html;
  assert.ok(html);
  assert.match(html, /<time dateTime="2026-12-24">/i);
  assert.match(html, /https:\/\/n8n\.io\/pricing\//);
  assert.match(html, /n8n-io\/n8n\/blob\/master\/LICENSE\.md/);
  assert.match(toText(html), /not affiliated with n8n/);
});

for (const automation of automations) {
  test(`the file for "${automation.slug}" can be imported`, async () => {
    const { slug, template } = automation;
    const response = await download.GET(new Request("https://m9m.test"), {
      params: Promise.resolve({ slug }),
    });
    assert.equal(
      response.headers.get("content-disposition"),
      `attachment; filename="${getWorkflowFileName(slug)}"`,
    );
    const text = await response.text();
    assert.doesNotMatch(text, /credentialId|webhookUrl|"secret"|apiKey/);

    const workflow = readWorkflowFile(text);
    let count = 0;
    const expected = buildTemplateGraph(template, () => `n${count++}`);
    assert.equal(workflow.name, template.name);
    assert.equal(workflow.edges.length, expected.edges.length);
    const byName = new Map(
      workflow.nodes.map((node) => [node.data?.stepName, node]),
    );
    for (const { type, data } of expected.nodes) {
      const node = byName.get(data.stepName as string);
      assert.equal(node?.type, type);
      assert.deepEqual(node?.data, data);
    }
  });
}

test("structured data repeats what the page shows", async () => {
  for (const { path, html, metadata } of await pages) {
    const [, json] =
      html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s) ?? [];
    const graph: Array<Record<string, unknown>> = JSON.parse(json)["@graph"];
    const page = graph.find(({ url }) => String(url).endsWith(path));
    assert.equal(page?.description, metadata.description, path);
    const crumbs = graph.find((thing) => thing["@type"] === "BreadcrumbList");
    assert.equal(crumbs === undefined, path === "/workflow-automation");
    assert.equal(
      html.includes('aria-label="Breadcrumb"'),
      crumbs !== undefined,
    );
    assert.doesNotMatch(json, /aggregateRating|FAQPage|"review/);
  }
});

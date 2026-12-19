import { test } from "node:test";
import assert from "node:assert/strict";
import { extractLinks, extractPages } from "../apps/api/src/analysis/flows.ts";

test("user flow: App Router pages, route groups and dynamic segments", () => {
  const pages = extractPages([
    "apps/web/src/app/page.tsx",
    "apps/web/src/app/repos/[id]/page.tsx",
    "apps/web/src/app/(marketing)/about/page.tsx",
    "apps/web/src/app/api/health/route.ts",
    "apps/web/src/app/layout.tsx",
    "apps/web/src/components/page.tsx",
  ]);
  const routes = pages.filter((p) => p.kind === "page").map((p) => p.route).sort();
  assert.deepEqual(routes, ["/", "/about", "/repos/:id"]);
  assert.equal(pages.find((p) => p.route === "/api/health")?.kind, "api");
});

test("user flow: links resolve to pages, including dynamic targets, and layout links are shared", () => {
  const pages = extractPages([
    "src/app/page.tsx",
    "src/app/repos/[id]/page.tsx",
    "src/app/layout.tsx",
  ]);
  const links = extractLinks(
    [
      { filePath: "src/app/page.tsx", content: `<a href="/repos/abc?tab=1">open</a> <a href="https://x.com">ext</a>` },
      { filePath: "src/app/layout.tsx", content: `<Link href="/">home</Link>` },
      { filePath: "src/app/repos/[id]/page.tsx", content: `router.push("/")` },
    ],
    pages,
  );
  const has = (from: string, to: string) => links.some((l) => l.from === from && l.to === to);
  assert.ok(has("page:/", "page:/repos/:id"));
  assert.ok(has("page:/repos/:id", "page:/"));
  // The layout link reaches "/" from the repo page. A self-link from "/" is skipped.
  assert.equal(links.filter((l) => l.to === "page:/" && l.via === "nav").length, 1);
  assert.equal(links.some((l) => l.to.includes("x.com")), false);
});

test("user flow: long whitespace after href does not cause slow matching (ReDoS guard)", () => {
  const pages = extractPages(["src/app/page.tsx", "src/app/about/page.tsx"]);
  const content = `<a href=${" ".repeat(150_000)}"/about">x</a> <a href="/about">ok</a>`;
  const started = performance.now();
  const links = extractLinks([{ filePath: "src/app/page.tsx", content }], pages);
  const ms = performance.now() - started;
  assert.ok(ms < 1000, `link scan took ${ms.toFixed(0)} ms`);
  assert.ok(links.some((l) => l.to === "page:/about"));
});

test("user flow: sources over the size cap are skipped", () => {
  const pages = extractPages(["src/app/page.tsx", "src/app/about/page.tsx"]);
  const big = `<a href="/about">x</a>` + " ".repeat(200_001);
  const links = extractLinks([{ filePath: "src/app/page.tsx", content: big }], pages);
  assert.equal(links.length, 0);
});

/**
 * User flow extraction. Finds pages from file paths (Next.js App Router and Pages Router)
 * and links between them from in-source navigation: href, router.push/replace, redirect, navigate.
 * Heuristic: dynamic routes are matched by segment, external URLs are ignored.
 */

export type FlowPage = {
  id: string;
  route: string;
  filePath: string;
  kind: "page" | "api";
};

export type FlowLink = { from: string; to: string; via: string };

const APP_PAGE = /(?:^|\/)app\/((?:[^/]+\/)*?)page\.(?:tsx|jsx|ts|js)$/;
const APP_API = /(?:^|\/)app\/((?:[^/]+\/)*?)route\.(?:ts|js)$/;
const PAGES_ROUTE = /(?:^|\/)pages\/((?:[^/]+\/)*?)([^/]+)\.(?:tsx|jsx|ts|js)$/;

/** Turns a URL-like path into a route. Route groups "(x)", slots "@x" and private folders "_x" are dropped. */
function toRoute(segments: string[]): string {
  const parts = segments
    .filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith("@") && !s.startsWith("_"))
    .map((s) => s.replace(/^\[\.\.\.(.+)\]$/, ":$1*").replace(/^\[(.+)\]$/, ":$1"));
  return "/" + parts.join("/");
}

export function extractPages(filePaths: string[]): FlowPage[] {
  const pages: FlowPage[] = [];
  for (const filePath of filePaths) {
    const app = APP_PAGE.exec(filePath);
    if (app) {
      const route = toRoute(app[1].split("/").filter(Boolean));
      pages.push({ id: `page:${route}`, route, filePath, kind: "page" });
      continue;
    }
    const api = APP_API.exec(filePath);
    if (api) {
      const route = toRoute(api[1].split("/").filter(Boolean));
      pages.push({ id: `api:${route}`, route, filePath, kind: "api" });
      continue;
    }
    const legacy = PAGES_ROUTE.exec(filePath);
    if (legacy && !/^_(app|document|error)$/.test(legacy[2])) {
      const dirs = legacy[1].split("/").filter(Boolean);
      const name = legacy[2] === "index" ? [] : [legacy[2]];
      const route = toRoute([...dirs, ...name]);
      const kind = dirs[0] === "api" ? "api" : "page";
      pages.push({ id: `${kind}:${route}`, route, filePath, kind });
    }
  }
  return pages;
}

const LINK_PATTERNS: { re: RegExp; via: string }[] = [
  { re: /href\s{0,4}=\s{0,4}\{?\s{0,4}["'`](\/[^"'`\s{}]{0,2048})["'`]/g, via: "link" },
  { re: /(?:router|navigation)\.(?:push|replace)\(\s*["'`](\/[^"'`\s]*)["'`]/g, via: "navigate" },
  { re: /\b(?:redirect|navigate|permanentRedirect)\(\s*["'`](\/[^"'`\s]*)["'`]/g, via: "redirect" },
];

/** Matches a link target to a known page. Dynamic segments (":id") accept any value. */
function matchPage(target: string, pages: FlowPage[]): FlowPage | undefined {
  const clean = target.split(/[?#]/)[0].replace(/\/$/, "") || "/";
  const targetParts = clean.split("/").filter(Boolean);
  let best: FlowPage | undefined;
  let bestScore = -1;
  for (const page of pages) {
    if (page.kind !== "page") continue;
    const parts = page.route.split("/").filter(Boolean);
    const exact = page.route === clean;
    if (exact) return page;
    if (parts.length !== targetParts.length && !parts.some((p) => p.endsWith("*"))) continue;
    let ok = true;
    let score = 0;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].startsWith(":")) continue;
      if (i >= targetParts.length || parts[i] !== targetParts[i]) {
        ok = false;
        break;
      }
      score++;
    }
    if (ok && (parts.length === targetParts.length) && score > bestScore) {
      best = page;
      bestScore = score;
    }
  }
  return best;
}

/** Sources above this size are skipped. They are generated or minified, not hand-written pages. */
export const MAX_SOURCE_CHARS = 200_000;

/** Targets a source links to, scanned once per source. Each link pattern gets a fresh RegExp. */
function scanTargets(content: string, pages: FlowPage[]): { to: FlowPage; via: string }[] {
  const out: { to: FlowPage; via: string }[] = [];
  for (const { re, via } of LINK_PATTERNS) {
    const pattern = new RegExp(re.source, "g");
    let m: RegExpExecArray | null;
    while ((m = pattern.exec(content)) !== null) {
      const to = matchPage(m[1], pages);
      if (to) out.push({ to, via });
    }
  }
  return out;
}

export function extractLinks(
  sources: { filePath: string; content: string }[],
  pages: FlowPage[],
): FlowLink[] {
  const byFile = new Map(pages.filter((p) => p.kind === "page").map((p) => [p.filePath, p]));
  const pageList = pages.filter((p) => p.kind === "page");
  const seen = new Set<string>();
  const links: FlowLink[] = [];
  for (const src of sources) {
    if (src.content.length > MAX_SOURCE_CHARS) continue;
    const isLayout = /(?:^|\/)app\/(?:[^/]+\/)*layout\.(?:tsx|jsx)$/.test(src.filePath);
    const owner = byFile.get(src.filePath);
    // Links in a layout appear on every page it wraps, so they are treated as shared navigation.
    const froms = isLayout ? pageList : owner ? [owner] : [];
    if (froms.length === 0) continue;
    const targets = scanTargets(src.content, pages);
    for (const from of froms) {
      for (const { to, via } of targets) {
        if (to.id === from.id) continue;
        const key = `${from.id}->${to.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        links.push({ from: from.id, to: to.id, via: isLayout ? "nav" : via });
      }
    }
  }
  return links;
}

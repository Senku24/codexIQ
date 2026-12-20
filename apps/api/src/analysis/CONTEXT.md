# CONTEXT: apps/api/src/analysis

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Derived insights from the index: unused-code candidates and generated README.

## Contents
| File | Role |
|------|------|
| `deadcode.ts` | `analyzeDeadCode(repoId)` returns `DeadFile[]` and `DeadSymbol[]`, each with `reason` and `confidence` (high, medium, low). `isFrameworkEntry(path)` exempts Next.js entry files (regex `ENTRY_RE`), for example `app/**/page.tsx`. Results are candidates for review, not proof. |
| `flows.ts` | `extractPages(filePaths)`, `extractLinks(sources, pages)`, types `FlowPage`, `FlowLink`, const `MAX_SOURCE_CHARS` (200 KB). Each source is scanned once. Sources over the cap are skipped. The href pattern uses bounded whitespace (`\s{0,4}`) so long whitespace cannot cause backtracking. Pages come from `app/**/page.tsx`, `app/**/route.ts` and `pages/**`. Route groups, slots and private folders are dropped. Links come from `href`, `router.push/replace`, and `redirect/navigate`. Layout files apply to every page. External URLs are ignored. Heuristic. |
| `docs.ts` | `generateRepoDocs(repoId, {polish, aiAllowed})` (polish is skipped when `aiAllowed` is false; max 1500 tokens) builds markdown from up to 80 files, 40 symbols (functions, classes, components, interfaces), edges and routes. If `polish` is set and an LLM is configured, `polishDraft` calls `complete()` from `lib/llm.ts`. On failure it returns the draft with `polished: false`. |

## Depends on
`lib/prisma.ts`, `lib/llm.ts` (`complete`), `chat/rag.ts` (`chatConfigured`).

## Used by
`routes/repos.ts` (`/:id/deadcode`, `/:id/generate-docs`, `/:id/flows`), `tests/core.test.ts` (`isFrameworkEntry`), `tests/flows.test.ts`.

## Contracts
Output types are mirrored in `apps/web/src/lib/api.ts` (`DeadCodeResult`). Polish must not invent features (system prompt enforces this).

## Last updated
2026-12-21: `aiAllowed` option; polish max tokens 3000 to 1500.
2026-12-19: polish moved to the shared LLM helper, so it now works with OpenAI as well as Anthropic.
2026-12-19: added `flows.ts` for the user-flow tab.
2026-12-19: `deadcode.ts` reads files, edges and exported symbols in parallel. Symbols carry no content. Reference checks use one identifier index per file (no regex per symbol). `flows.ts` hardened after a security review (ReDoS, size cap).

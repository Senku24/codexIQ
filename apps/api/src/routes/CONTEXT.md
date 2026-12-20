# CONTEXT: apps/api/src/routes

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Every `/repos` endpoint. Validates input with zod and delegates to indexer, analysis, search and chat modules.

## Contents
| File | Role |
|------|------|
| `me.ts` | Exports `meRouter`: `GET /me` (login, limits, import quota used and reset time) and `DELETE /me` (deletes all the caller's repos and the account; 409 while an import runs; the quota ledger stays). |
| `internal.ts` | Exports `internalRouter`: `POST /internal/purge` runs the retention purge (token only, no user). |
| `repos.ts` | About 770 lines. Exports `reposRouter`. `reposRouter.param("id")` returns 404 unless the repo belongs to `req.user` (so every `:id` route is owner-scoped). `publicRepo()` strips `ownerId`. Helper `route()` forwards async errors. `activeImports` set limits concurrent imports. Endpoints listed below. |

Endpoints (all under `/repos`):
- `POST /` import a public GitHub URL (zod `importSchema`). Returns 429 when the same repo is importing or two imports are already running, and 429 `{ code: "import_quota", retryAt }` when the user used `IMPORTS_PER_DAY` in the last 24 h. Otherwise records a `started` import event, creates the repo (owned by the caller) and job, and starts `runIndexJob`; the event becomes `succeeded` or `failed` when it ends.
- `GET /` list the caller's repos (includes `expiresAt`). `GET /:id` repo detail. `DELETE /:id` removes the repo and all derived rows by cascade (409 while pending or indexing).
- `GET /:id/job` latest job (progress and phase).
- `GET /:id/overview` counts by symbol kind and by language, sample symbols, stats.
- `GET /:id/files?path=` file tree, or file content for one path.
- `GET /:id/symbols?kind=&q=` symbol list.
- `GET /:id/graph` file import graph (`graph.nodes`, `graph.edges`).
- `GET /:id/routes` Express route declarations.
- `GET /:id/search?q=` hybrid search (uses `search/hybrid.ts`).
- `GET /:id/deadcode` dead-code candidates with confidence.
- `GET /:id/flows` user flow: `pages` (Next.js app and pages routes, dynamic segments as `:x`) and `links` (href, push/replace, redirect, and layout nav links). Loads file content only for page and layout files.
- Read-only GETs (overview, files, symbols, graph, routes, deadcode, flows) pass through `lib/response-cache.ts` (`X-Cache: HIT|MISS`).
- `POST /:id/generate-docs` body `{ polish?: boolean }`, README markdown. Polish counts as one AI call (see caps below).
- AI caps: chat and polish call `aiDecision()` (`reserveAiCall`): `AI_ENABLED`, `AI_CHATS_PER_USER_PER_DAY`, `AI_DAILY_CALL_CAP`. Over a cap, chat answers with search results plus a notice and polish is skipped. Nothing is counted when no AI key is set.
- `GET /:id/chats`, `GET /:id/chats/:chatId` chat sessions and messages.
- `POST /:id/chat` body `{ message, chatId? }`, RAG answer with citations.

## Depends on
`indexer/pipeline.ts`, `indexer/resolve.ts`, `analysis/deadcode.ts`, `analysis/docs.ts`, `chat/rag.ts`, `search/hybrid.ts`, `lib/prisma.ts`, `lib/github.ts`, `lib/llm.ts` (via `chatConfigured`).

## Used by
`apps/api/src/index.ts`. Web client in `apps/web/src/lib/api.ts` calls these paths.

## Contracts
Response shapes are typed in `apps/web/src/lib/api.ts`. Changing a field name here requires updating that file and the web components that use it. Every route needs a resolved user (`req.user`); data is scoped to its owner.

## Last updated
2026-12-21: v3 ownership, import quota, `/me`, `/internal/purge`.
2026-12-19: initial map.

2026-12-19: added `/:id/flows`. Added the response cache for read-only repo GETs. Cache is wired in `index.ts`.
2026-12-19: `GET /:id/symbols` returns 400 for an unknown `kind`. `GET /:id/flows` runs its repo check and path query in parallel. Search, deadcode and flows share a 60/min per-IP limit (set in `index.ts`).
2026-12-20: added `DELETE /:id`.

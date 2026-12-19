# CONTEXT: apps/api/src/routes

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Every `/repos` endpoint. Validates input with zod and delegates to indexer, analysis, search and chat modules.

## Contents
| File | Role |
|------|------|
| `repos.ts` | About 690 lines. Exports `reposRouter`. Helper `route()` forwards async errors. `activeImports` set limits concurrent imports. Endpoints listed below. |

Endpoints (all under `/repos`):
- `POST /` import a public GitHub URL (zod `importSchema`). Returns 429 when the same repo is importing or two imports are already running. Otherwise creates repo and job and starts `runIndexJob` in the background.
- `GET /` list repos. `GET /:id` repo detail. `DELETE /:id` removes the repo and all derived rows by cascade (409 while pending or indexing).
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
- `POST /:id/generate-docs` body `{ polish?: boolean }`, README markdown.
- `GET /:id/chats`, `GET /:id/chats/:chatId` chat sessions and messages.
- `POST /:id/chat` body `{ message, chatId? }`, RAG answer with citations.

## Depends on
`indexer/pipeline.ts`, `indexer/resolve.ts`, `analysis/deadcode.ts`, `analysis/docs.ts`, `chat/rag.ts`, `search/hybrid.ts`, `lib/prisma.ts`, `lib/github.ts`, `lib/llm.ts` (via `chatConfigured`).

## Used by
`apps/api/src/index.ts`. Web client in `apps/web/src/lib/api.ts` calls these paths.

## Contracts
Response shapes are typed in `apps/web/src/lib/api.ts`. Changing a field name here requires updating that file and the web components that use it. No authentication is implemented (preview only).

## Last updated
2026-12-19: initial map.

2026-12-19: added `/:id/flows`. Added the response cache for read-only repo GETs. Cache is wired in `index.ts`.
2026-12-19: `GET /:id/symbols` returns 400 for an unknown `kind`. `GET /:id/flows` runs its repo check and path query in parallel. Search, deadcode and flows share a 60/min per-IP limit (set in `index.ts`).
2026-12-20: added `DELETE /:id`.

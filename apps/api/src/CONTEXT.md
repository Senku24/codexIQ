# CONTEXT: apps/api/src

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Server source: app bootstrap, routes, indexing pipeline, analysis, search and chat.

## Contents
| Path | Role |
|------|------|
| `index.ts` | Express app. Loads `dotenv/config` and validates config with `loadConfig()` (exits on error). `trust proxy` from `TRUST_PROXY`. CORS to `WEB_ORIGIN`. JSON access log (method, path, status, ms; no query or body). When `API_SHARED_SECRET` is set, `requireApiToken` returns 401 unless `x-codexiq-token` matches (only `/health` and `/readyz` are open). Content-type check (415). JSON body limit 1 MB. After the token gate, `requireUser` resolves the caller from `x-codexiq-user-id` and `x-codexiq-user-login` (401 without them; one local user when no secret is set). Rate limit (`RATE_LIMIT_PER_MINUTE`, per user) on every POST under `/repos`. `GET /health` is liveness and returns `{ ok, service, embeddings, chat }`. `GET /readyz` runs `SELECT 1` and returns 503 when the database is down. Mounts `reposRouter` at `/repos`, `meRouter` at `/me` and `internalRouter` at `/internal`. Unknown routes return JSON 404. Body-parse errors return 4xx. Other errors return a generic 500. On startup marks unfinished jobs, their repos and their `started` import events as failed, and starts the retention purge timer. Listens on `API_HOST`:`PORT`. SIGTERM and SIGINT close the server and disconnect Prisma, with a forced exit after `SHUTDOWN_TIMEOUT_MS`. |
| `routes/` | HTTP surface. See `routes/CONTEXT.md`. |
| `indexer/` | Clone-to-index pipeline: walk, parse, resolve, chunk, embed. See `indexer/CONTEXT.md`. |
| `analysis/` | Dead-code heuristic and README generator. See `analysis/CONTEXT.md`. |
| `chat/` | RAG chat with citations. See `chat/CONTEXT.md`. |
| `search/` | Hybrid keyword, symbol, path and vector search. See `search/CONTEXT.md`. |
| `lib/` | Shared helpers: Prisma client, GitHub URL parsing, embeddings, LLM. See `lib/CONTEXT.md`. |

## Depends on
`lib/prisma.ts` for every data access. Express, ts-morph, simple-git, zod.

## Used by
`routes/repos.ts` (all handlers), `indexer/pipeline.ts`.

## Contracts
- Express 4: async handlers must go through `route()` in `routes/repos.ts` so rejections reach the error handler.
- Keep module imports ESM with `.js` extensions.

## Last updated
2026-12-21: v3 accounts. `requireUser`, `/me`, `/internal/purge`, per-user rate limit, import events closed on boot.
2026-12-20: `index.ts` mounts `requireApiToken(config.API_SHARED_SECRET)` before the origin check, for the Vercel plus Render deployment.
2026-12-19: production readiness. Config validation, rate limit, access log, /readyz, graceful shutdown, JSON 404 and body-error handling.
2026-12-19: `index.ts` mounts `responseCache` before the `/repos` router.
2026-12-19: `index.ts` rejects requests whose decoded URL contains a NUL byte with 400 (Postgres cannot store them). Adds a 60/min per-IP limit on GET search, deadcode and flows (`heavyRead`, not an env var).

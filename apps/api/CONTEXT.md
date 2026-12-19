# CONTEXT: apps/api

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Express 4 API for CodexIQ. It imports public GitHub repositories, runs the in-process indexer, stores results in Postgres + pgvector through Prisma, and serves search, graph, routes, dead code, docs and RAG chat.

## Contents
| Path | Role |
|------|------|
| `package.json` | `@codexiq/api`, ESM. Scripts: `dev` (tsx watch), `build` (tsc), `start`, `db:generate`, `db:migrate`, `db:push`. Deps: express, @prisma/client, ts-morph, simple-git, zod, cors, dotenv, ignore. |
| `tsconfig.json` | Compiles `src/` to `dist/` (used by build and Docker). |
| `.env` | Local secrets and config. Untracked and git-ignored. Read variable names only, never print values. |
| `prisma/` | Schema and migrations. See `prisma/CONTEXT.md`. |
| `src/` | Source. See `src/CONTEXT.md`. |
| `clones/` | Runtime shallow clones (CLONES_DIR). Untracked and git-ignored. |

## Depends on
Postgres 16 with pgvector; `CLONES_DIR`, limits and AI provider env vars (see AGENTS.md section 6); network access to github.com, api.openai.com, api.voyageai.com, api.anthropic.com.

## Used by
`apps/web` (HTTP via `/repos` routes), root tests (`apps/api/src/...`), Dockerfile `api` target, compose `api` service.

## Contracts
- Listens on `PORT` (default 4000) and `API_HOST` (default 127.0.0.1; Docker sets 0.0.0.0).
- Does not authenticate requests. Keep behind the gateway (see docs/ASSESSMENT.md P0).
- Startup: `prisma migrate deploy` runs in the Docker `api` command before `node dist/index.js`.

## Last updated
2026-12-19: LLM and embedding providers are now selected in `src/lib/llm.ts` and `src/lib/embeddings.ts`, with OpenAI preferred.

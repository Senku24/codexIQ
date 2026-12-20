# CONTEXT: repository root

> AI-agent map. Read this first. Keep it in sync with every change (rules in AGENTS.md).

## Purpose

CodexIQ is an AI codebase-intelligence web app. A user imports a public GitHub repository. The API clones it shallowly, indexes it (files, symbols, import edges, Express routes, chunks, optional embeddings) and serves search, dependency graph, API explorer, dead-code candidates, generated docs, SARIF report review and RAG chat with `path:line` citations.

## Contents

| Path | Role |
|------|------|
| `AGENTS.md` | Central agent rules, commands, env var reference, skills. Read first. |
| `CLAUDE.md` | Imports AGENTS.md for Claude Code. |
| `CONTEXT.md` | This file. |
| `README.md` | Human product summary, stack, API table, caps. |
| `package.json` | npm workspaces (`apps/*`). Scripts: `test`, `dev`, `dev:api`, `dev:web`, `db:up`, `db:down`, `db:migrate`, `db:generate`, `build`. |
| `package-lock.json` | Lockfile. Do not hand-edit. |
| `.env.example` | Template for all env vars. Copy to `apps/api/.env`. |
| `.gitignore` | Ignores node_modules, .next, .env, .env.local, logs, clones, caches. |
| `.dockerignore` | Allow-list for the Docker build context. Add new source folders here or the image misses them. |
| `Dockerfile` | Multi-stage build: `build` (npm ci, prisma generate, test, build; `SITE_URL` build arg sets `NEXT_PUBLIC_SITE_URL`), `api` (migrate deploy then `exec` the API so SIGTERM reaches Node), `web` (next start). |
| `Dockerfile.api` | API-only image for Render. Installs the api workspace, generates Prisma, runs `tsc`, then `prisma migrate deploy` and `exec node apps/api/dist/index.js`. Runs as `node` with `API_HOST=0.0.0.0`, `CLONES_DIR=/tmp/clones`. Build context is the repo root. |
| `render.yaml` | Render Blueprint for the API web service (docker, `/readyz` health check, 1 instance, Starter plan). Secrets are `sync: false`; `API_SHARED_SECRET` is generated. |
| `docker-compose.yml` | Local dev Postgres (pgvector pg16) on 127.0.0.1:5432. |
| `compose.preview.yml` | One-host private preview: api (healthcheck on `/readyz`), web (healthcheck on `/robots.txt`), Caddy gateway with basic auth (starts after web and api are healthy). Database is external (Neon). Reads DATABASE_URL, DIRECT_URL, DOMAIN, PASSWORD_HASH, AI provider vars, TRUST_PROXY and RATE_LIMIT_PER_MINUTE. |
| `.DS_Store` | macOS metadata. Ignored. |

Folders: `.github/` (CI), `apps/` (api and web), `docs/` (scope, assessment, deploy), `infra/` (Caddy and SQL), `tests/` (node:test suite).

## Depends on

Node 22, npm workspaces, Docker (Postgres and preview).

## Used by

Every folder. Compose and Dockerfile read `apps/`, `infra/`, `package*.json`, `tests/`.

## Contracts

- Node 22. `npm test` must pass and `npm run build` must succeed before a change is done.
- Compose services publish only the gateway (80/443) in preview.

## Last updated
2026-12-21: v3 on branch `v3`. GitHub sign-in, per-user ownership and limits, 24 h retention, AI caps, Vercel Web Analytics. Basic auth removed from the web app (the Caddy preview still has its own).
2026-12-20: Vercel (web) plus Render (API) deployment. Added `Dockerfile.api`, `render.yaml`, API shared-secret gate, web basic-auth middleware and `/api` proxy.
2026-12-19: database moved to Neon. Preview compose no longer runs Postgres. Earlier: 2026-12-19: production readiness. Compose health checks, build-time site URL, API hardening. Earlier: iOS folder removed; OpenAI default provider (`apps/api/src/lib/llm.ts`); AGENTS.md, CLAUDE.md and CONTEXT.md convention.

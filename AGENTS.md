# AGENTS.md

Central rules, skills and tools for AI agents working in CodexIQ. Read this file first, then the `CONTEXT.md` of every folder you touch.

## 1. Required reading order

1. This file.
2. The root `CONTEXT.md`.
3. The `CONTEXT.md` of each folder you will read or change, from the root down to the leaf folder.

Do not start editing a folder until you have read its `CONTEXT.md`.

## 2. CONTEXT.md rule (mandatory)

- Every tracked folder has a `CONTEXT.md`. It is written only for AI agents. It explains the folder completely: every file and component, its role, exports, dependencies, callers and contracts.
- Keep it current. Any change in a folder (add, rename, delete, behaviour, export, route, env var, schema, config or dependency) must update that folder's `CONTEXT.md` in the same change.
- Cross-folder effects also update the other side. If a change alters an export used by another folder, a route the web app calls, or an env var read elsewhere, update the `CONTEXT.md` of every affected folder, including the parent when a child is added or removed.
- New folder: create its `CONTEXT.md` in the same change. Deleted folder: delete its `CONTEXT.md` and remove it from the parent's contents table.
- Describe what exists now, not what used to exist. Record the date and a one-line reason in the `Last updated` section.
- Excluded from the rule (any depth): `node_modules/`, `.git/`, `.npm-cache/`, `.next/`, `dist/`, `clones/` and generated Prisma client output. These are caches, build output or generated files.

## 3. Project rules

- **Scope:** the web app (Next.js UI + Express API) is the only product surface. VS Code and Cursor extensions are planned (`docs/MVP-SCOPE.md`). The iOS companion was removed; do not recreate it.
- **AI providers:** OpenAI is the default for chat. Embeddings are off unless `EMBEDDING_PROVIDER` is set (keyword and symbol search by default). Anthropic and Voyage remain supported. Selection logic lives in `apps/api/src/lib/llm.ts` and `apps/api/src/lib/embeddings.ts`. Any new env var must be added to `.env.example`, `compose.preview.yml` and `docs/DEPLOY.md` where relevant.
- **Secrets:** never commit `.env`, `.env.local` or key values. Use `.env.example` for variable names only. Do not print key values into chat, logs or docs. Local `apps/api/.env` and `apps/web/.env.local` exist; read them only for variable names.
- **Source disclosure:** embeddings send code chunks, chat sends excerpts and history, doc polish sends a draft. Do not add a provider call without documenting what it sends in `docs/DEPLOY.md`.
- **Exposure:** only the gateway publishes ports in the preview. Do not expose 3000, 4000 or 5432. The API does not authenticate direct traffic (see `docs/ASSESSMENT.md`, P0 items).
- **Git:** commit or push only when the user asks. Work on a branch for PRs. Do not force-push `main`.
- **Database:** new schema changes go through Prisma migrations in `apps/api/prisma/migrations/`. Never reset a database that has real data.
- **Language:** repo docs use plain English, short sentences and tables. Keep CONTEXT.md factual and terse.

## 4. Tools (commands)

Run from the repository root unless noted.

| Task | Command |
|------|---------|
| Install | `npm ci` |
| Prisma client | `npm run db:generate` |
| Start Postgres (pgvector) | `npm run db:up` |
| Apply migrations | `npm exec -w apps/api -- prisma migrate deploy` |
| Dev servers (API :4000, web :3000) | `npm run dev` or `npm run dev:api` / `npm run dev:web` |
| Tests (node:test) | `npm test` |
| Build API (tsc) and web (next build) | `npm run build` |
| Validate preview compose | `DATABASE_URL=postgresql://u:p@h/db DIRECT_URL=postgresql://u:p@h/db DOMAIN=example.com PASSWORD_HASH=x docker compose -f compose.preview.yml config --quiet` |

Verification before reporting a change as done: run `npm test` and `npm run build`. Report failures with their output.

## 5. API surface (quick reference)

Defined in `apps/api/src/routes/repos.ts`, mounted at `/repos`. Full detail in `apps/api/src/CONTEXT.md` and `apps/api/src/routes/CONTEXT.md`.

`POST /repos` import · `GET /repos`, `GET /repos/:id`, `DELETE /repos/:id` · `GET /repos/:id/job` · `GET /repos/:id/files?path=` · `GET /repos/:id/overview` · `GET /repos/:id/symbols` · `GET /repos/:id/graph` · `GET /repos/:id/routes` · `GET /repos/:id/flows` · `GET /repos/:id/search?q=` · `GET /repos/:id/deadcode` · `POST /repos/:id/generate-docs` · `GET /repos/:id/chats` · `GET /repos/:id/chats/:chatId` · `POST /repos/:id/chat`

Health: `GET /health` is liveness and reports the active embedding and chat providers. `GET /readyz` checks the database and is used by Compose.

## 6. Environment variables

| Name | Purpose |
|------|---------|
| `DATABASE_URL` | Postgres app connection (Neon: pooled host, `pgbouncer=true`) |
| `DIRECT_URL` | Postgres direct connection for Prisma migrations (Neon: host without `-pooler`) |
| `PORT`, `WEB_ORIGIN` | API port and allowed browser origin |
| `CLONES_DIR`, `MAX_REPO_BYTES`, `MAX_SOURCE_FILES` | Import limits |
| `OPENAI_API_KEY`, `OPENAI_CHAT_MODEL`, `OPENAI_EMBEDDING_MODEL` | OpenAI (default) |
| `EMBEDDING_PROVIDER`, `LLM_PROVIDER` | Optional forced provider |
| `VOYAGE_API_KEY`, `VOYAGE_EMBEDDING_MODEL` | Voyage embeddings (alternative) |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Anthropic chat (alternative) |
| `TRUST_PROXY` | Proxy hops trusted for client IP (default 1) |
| `RETENTION_HOURS` | Hours a repo is kept after indexing finishes, then auto-deleted (default 24, 0 = keep) |
| `IMPORTS_PER_DAY` | Imports one user may start per rolling 24 h (default 1; failed imports do not count) |
| `AI_ENABLED`, `AI_CHATS_PER_USER_PER_DAY`, `AI_DAILY_CALL_CAP` | Paid AI limits: master switch (default true), calls per user per UTC day (15), calls across all users per UTC day (200). Over a limit the answer is search results only |
| `BLOCKED_GITHUB_LOGINS` | Comma-separated GitHub logins the API refuses (optional kill switch) |
| `RATE_LIMIT_PER_MINUTE` | Per-IP limit on import, chat and doc generation (default 20) |
| `SHUTDOWN_TIMEOUT_MS` | Forced exit after SIGTERM (default 10000) |
| `API_HOST` | API bind address (default 127.0.0.1; the Docker image sets 0.0.0.0) |
| `NEXT_PUBLIC_API_URL`, `INTERNAL_API_URL` | Web to API URLs (`apps/web/.env.local`) |
| `NEXT_PUBLIC_SITE_URL` | Public site URL for SEO files (read at web build time). On Vercel it falls back to `VERCEL_PROJECT_PRODUCTION_URL` |
| `API_SHARED_SECRET` | API and web. When set (16+ chars) the API requires it in `x-codexiq-token` except on `/health` and `/readyz`; the web proxy and server rendering send it |
| `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | Web. GitHub sign-in (Auth.js). All three required; on Vercel the site returns 503 until they are set. Unset locally = no sign-in |
| `CRON_SECRET` | Web. Bearer token Vercel Cron sends to `/api/cron/purge` |

## 6a. Design

The visual system is recorded in `docs/DESIGN.md`. Read it before changing any UI. Its rules apply to every component.

## 6b. UI library (ui-sdk)

- Before using ui-sdk, follow the ui-sdk skill if it's installed, and read `node_modules/@ui-sdk/react/docs/llms.txt`.
- To build a new component, also search `node_modules/@ui-sdk/react/docs/core.md` by heading, and read `rendering.md` next to it.
- Import each component from its own entry, like `@ui-sdk/react/menu`. Style it with our tokens in `apps/web/src/app/globals.css`.
- Global CSS order: `@ui-sdk/core/layer.css`, then Tailwind, then `@ui-sdk/core/web.css` in `layer(components)`. Our component classes sit in `@layer components`, so Tailwind utilities still override them.
- Use ui-sdk where it gives behaviour (menus, toggles, segmented controls, tooltips, collapsibles). Keep custom code for things it does not provide, such as the draggable and resizable workspace window.

## 7. Skills

No project-specific skills are defined yet. Add one here as a block with: name, when to use it, steps, and the files it touches. Keep each skill short enough to follow in one pass.

## 8. Reference docs

- `README.md`: product summary, stack, API table.
- `docs/MVP-SCOPE.md`: scope cuts, milestones, platform roadmap.
- `docs/ASSESSMENT.md`: engineering review and release priorities (P0 to P2).
- `docs/DEPLOY.md`: local, one-host and Vercel plus Render runbook.

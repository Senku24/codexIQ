# CodexIQ

**Understand any codebase in minutes, not weeks.**

AI codebase intelligence: import a public GitHub repo, index it, search, chat with citations, explore the dependency graph and APIs, surface likely dead code, and generate living docs.

## Features

| Area | What you see |
|------|--------------|
| **Architecture** | Layers, entry points, hub files and the components in each file |
| **Structure** | Proportional folder map, coloured by layer |
| **Dependencies** | Import graph with layer filters, and change impact for any file |
| **Endpoints** | Each Express route, its middleware and the files its handler depends on |
| **Chat and search** | Hybrid search, and answers that cite `path:line` |
| **Reports** | Local SARIF review and large-file hints |
| **Dead code and docs** | Orphan candidates and a README draft |

## live screenshots:
![alt text](image.png)

![alt text](<Screenshot 2026-12-20 at 12.34.22 AM.png>)

![alt text](<Screenshot 2026-12-20 at 12.35.29 AM.png>)

![alt text](<Screenshot 2026-12-20 at 12.38.04 AM.png>)

![alt text](<Screenshot 2026-12-20 at 12.38.54 AM.png>)

![alt text](<Screenshot 2026-12-20 at 12.39.29 AM.png>)


## Architecture

```
Next.js ──HTTP──▶ Express API ──▶ Postgres (+ pgvector)
                       └──▶ Indexer (in-process async)
                              clone → walk → parse → chunk → embed
```

Frontend polls `GET /repos/:id/job` every 2s. No Redis, no workers, no WebSockets.

## Stack

- **Web:** Next.js 15, React 19, Tailwind v4, Shiki, React Flow (`@xyflow/react`)
- **API:** Express, Prisma, ts-morph, simple-git
- **DB:** Postgres 16 + pgvector (Docker Compose)
- **AI:** OpenAI (embeddings, chat, optional doc polish) by default; Anthropic Claude and Voyage supported as alternatives

## Private preview

Read the [engineering review](docs/ASSESSMENT.md) and [setup and release guide](docs/DEPLOY.md) before running the preview. Use a fresh database and one API process. This version adds a focused dependency map, reverse impact traversal, component source jumps, local SARIF report review, and a private Compose configuration. Public GitHub repositories only. Graph extraction covers JS and TS. Do not expose the API directly or share this deployment across customers.

## API surface

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/repos` | Import public GitHub URL |
| GET | `/repos`, `/repos/:id` | List / detail |
| GET | `/health` | Liveness and active providers |
| GET | `/readyz` | Readiness (database check) |
| GET | `/repos/:id/job` | Index progress |
| GET | `/repos/:id/files?path=` | Tree / file content |
| GET | `/repos/:id/overview` | Stats |
| GET | `/repos/:id/symbols` | Symbol list |
| GET | `/repos/:id/graph` | Dependency graph |
| GET | `/repos/:id/routes` | Express routes |
| GET | `/repos/:id/search?q=` | Hybrid search |
| POST | `/repos/:id/chat` | RAG / retrieval chat |
| GET | `/repos/:id/chats` | Chat sessions |
| GET | `/repos/:id/deadcode` | Orphan files/exports |
| GET | `/repos/:id/flows` | User flow: pages and links between them |
| POST | `/repos/:id/generate-docs` | README markdown |

## Caps

- ~5,000 source files · ~50 MB walked source · shallow clone · public GitHub only
- Import, chat and README generation are rate limited per client IP (`RATE_LIMIT_PER_MINUTE`, default 20 per minute)

## Web configuration

- Local: put `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL` in `apps/web/.env.local`. Next.js reads that path only.
- Preview: Compose sets the site URL from `DOMAIN` at build time.
- Design rules: [docs/DESIGN.md](docs/DESIGN.md).

## Repo layout

```
codexiq/
├── apps/api/          Express + indexer + Prisma
├── apps/web/          Next.js UI
├── docker-compose.yml Postgres + pgvector
├── docs/MVP-SCOPE.md
└── README.md
```

## Deploy on Vercel and Render

The web app (`apps/web`) deploys to Vercel and the API (`Dockerfile.api`, `render.yaml`) to Render, with Neon for Postgres. Users sign in with GitHub, each user sees only their own repositories (one import per day, deleted automatically 24 hours after indexing), AI answers are capped per user and per day, and the API sits behind a shared secret. Steps are in the Vercel and Render section of [docs/DEPLOY.md](docs/DEPLOY.md).

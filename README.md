# CodexIQ

**Understand any codebase in minutes, not weeks.**

AI codebase intelligence: import a public GitHub repo, index it, search, chat with citations, explore the dependency graph and APIs, surface likely dead code, and generate living docs.

## Feature complete (MVP + stretch)

| Milestone | Status |
|-----------|--------|
| **M0** Import → clone → file tree + Shiki viewer | ✅ |
| **M1** ts-morph symbols, import edges, Express routes | ✅ |
| **M2** AST chunks + embeddings + hybrid search | ✅ |
| **M3** RAG chat with path:line citations | ✅ |
| **M4** React Flow dependency graph + API explorer | ✅ |
| **M5** Dead-code heuristic + README generator | ✅ |

### Deferred (intentionally)

- GitHub OAuth / private repos (public URL import first)
- Multi-language Tree-sitter, Redis/BullMQ/WebSockets scale path
- Security scanners, health scores, auto architecture diagrams (V2)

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
- **AI:** Claude (chat + optional doc polish); Voyage / OpenAI embeddings

## Quick start

```bash
cd codexiq
npm install
npm run db:up
cd apps/api && npx prisma db push && cd ../..

# Terminal 1
npm run dev:api    # :4000

# Terminal 2
npm run dev:web    # :3000
```

Optional keys in `apps/api/.env`:

```bash
OPENAI_API_KEY=        # or VOYAGE_API_KEY for vectors
ANTHROPIC_API_KEY=     # full chat + doc polish
```

Without keys: keyword search, retrieval-only chat, structural docs still work.

## API surface

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/repos` | Import public GitHub URL |
| GET | `/repos`, `/repos/:id` | List / detail |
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
| POST | `/repos/:id/generate-docs` | README markdown |

## Caps

- ~5,000 source files · ~50 MB walked source · shallow clone · public GitHub only

## Design

Liquid glass dark UI: animated mesh background, glass surfaces, gradient accents (violet / cyan / pink), glow shadows, motion on panels and progress.

## Repo layout

```
codexiq/
├── apps/api/          Express + indexer + Prisma
├── apps/web/          Next.js UI
├── docker-compose.yml Postgres + pgvector
├── docs/MVP-SCOPE.md
└── README.md
```
### screenshots
<img width="1233" height="834" alt="Screenshot 2026-08-04 at 12 57 04 AM" src="https://github.com/user-attachments/assets/e76abbba-d805-4798-ba36-7e1b347d5c1b" />

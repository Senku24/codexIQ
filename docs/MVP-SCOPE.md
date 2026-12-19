# CodexIQ — MVP scope cut

Derived from the PRD with deliberate cuts for a solo, part-time build.

## In MVP (PRD B, C, D, part of 10)

- Import a public GitHub repo by URL (no OAuth)
- Index: file tree, functions/classes/exports, import graph, Express-style routes
- Semantic search over the code
- AI chat with answers that cite files and line ranges (click-through to viewer)
- Simple dashboard: repo overview, indexing progress, chat, search

## Deferred

| PRD feature | Why it waits |
|-------------|--------------|
| GitHub OAuth + private repos (A) | OAuth/token plumbing; public URL proves the product first |
| Architecture Explorer / auto-diagrams (E) | Needs a reliable graph first; ship raw deps, diagrams in V2 |
| Dead code, health score, doc gen, onboarding (I, J, K, 9) | Built on a solid index; distracting before that |
| Section 7 (security, smells, refactor) | Genuinely V2 |
| WebSockets, BullMQ, Redis, 100k-file (12, 16) | Polling + in-process jobs + 5k-file cap for MVP |
| Multi-language parsing | JS/TS only via ts-morph |

## Architecture (two processes, one DB)

```
Next.js ──HTTP──▶ Express API ──▶ Postgres (+ pgvector)
                       └──▶ Indexer (async in API process)
```

No Redis, no queue, no WebSockets. Jobs table + 2s polling.

## Milestones

| ID | Goal |
|----|------|
| M0 | Import → clone → file tree + Shiki viewer |
| M1 | ts-morph symbols, edges, routes; overview stats |
| M2 | Chunk + embed + hybrid search ✅ |
| M3 | RAG chat with citations ✅ |
| M4 | React Flow graph + API explorer ✅ |
| M5 | Dead-code heuristic + README gen ✅ (OAuth still deferred) |

## Caps

- ~5,000 source files
- ~50 MB walked source
- Shallow clone (`--depth 1`)
- Public GitHub only

## Platform roadmap

| Stage | Surface | Status | Notes |
|-------|---------|--------|-------|
| 1 | Web app (Next.js + Express API) | Building now | Private preview per docs/DEPLOY.md |
| 2 | VS Code extension | Planned | Thin client over the REST API: find a feature's start, dependencies and impact from the editor |
| 2 | Cursor extension | Planned | Cursor is a VS Code fork, so the VS Code extension should be reused with Cursor-specific checks |

Prerequisites for stage 2: user sessions with per-repository authorization (ASSESSMENT P0), and a hosted API the editor can reach. Extensions must not send API keys or source outside the same disclosure rules as the web app.

The iOS companion was removed. It is not on the roadmap.

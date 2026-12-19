# CONTEXT: apps/api/src/lib

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Shared API helpers: database client, provider selection, GitHub access, config, rate limiting.

## Contents
| File | Export | Role |
|------|--------|------|
| `prisma.ts` | `prisma` | Prisma client singleton. |
| `llm.ts` | `getLlmProvider()`, `llmConfigured()`, `complete({system,user,maxTokens})` | Chat provider. OpenAI by default (requires `OPENAI_CHAT_MODEL`, sends `reasoning_effort: "low"`). Anthropic as fallback. 45 s timeout. |
| `embeddings.ts` | `getEmbeddingProvider()`, `embeddingsConfigured()`, `embedQuery(text)`, `embedDocuments(entries)`, `vectorToSql(vec)`, `EMBEDDING_DIMS` | OpenAI embeddings by default (1024 dims). Voyage as fallback. Batches of 64. Returns null when no key is set. |
| `github.ts` | `parseGithubUrl(input)` | Accepts public GitHub repository URLs only. |
| `config.ts` | `loadConfig(env)`, type `Config` | Zod-validated runtime config. Empty strings count as unset. Errors name variables, never values. Called once at startup. |
| `response-cache.ts` | `responseCache` (middleware), `invalidateRepoCache(repoId)` | In-memory cache for read-only repo GETs. Keyed by repo generation, so re-indexing invalidates old entries. 10 min TTL, 300 entries, 32 MB total, 2 MB per response (larger ones are served, not stored). Least recently used eviction. 200 responses only. Memory only, per process. |
| `rate-limit.ts` | `createRateLimiter(opts)`, `rateLimit(opts)` | Fixed-window per-IP limiter (memory only). Returns 429 with `Retry-After`. |

## Depends on
`@prisma/client`, `zod`, `express` (types), provider env vars listed in `AGENTS.md`.

## Used by
`index.ts`, `routes/repos.ts`, `chat/rag.ts`, `analysis/docs.ts`, `search/hybrid.ts`, `indexer/embed-store.ts`, `tests/`.

## Contracts
- A new env var is added to `config.ts` (if read at startup), `.env.example`, `compose.preview.yml` and `docs/DEPLOY.md`.
- Rate limits are per instance. Multiple API instances need a shared store first.

## Last updated
2026-12-19: added `config.ts` and `rate-limit.ts` for production readiness.
2026-12-19: added `response-cache.ts`.

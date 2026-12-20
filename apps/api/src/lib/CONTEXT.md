# CONTEXT: apps/api/src/lib

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Shared API helpers: database client, provider selection, GitHub access, config, rate limiting.

## Contents
| File | Export | Role |
|------|--------|------|
| `prisma.ts` | `prisma` | Prisma client singleton. |
| `llm.ts` | `getLlmProvider()`, `llmConfigured()`, `complete({system,user,maxTokens})` | Chat provider. OpenAI by default (requires `OPENAI_CHAT_MODEL`, sends `reasoning_effort: "low"`). Anthropic as fallback. 45 s timeout. |
| `purge.ts` | `purgeExpiredRepos(ttlHours, now?)`, `startPurgeTimer(ttlHours)` | Deletes ready or failed repos not updated within `REPO_TTL_HOURS` (cascades). Runs at startup and every 10 min. Off when the value is 0 (default). Never touches pending or indexing repos. |
| `embeddings.ts` | `getEmbeddingProvider()`, `embeddingsConfigured()`, `embedQuery(text)`, `embedDocuments(entries)`, `vectorToSql(vec)`, `EMBEDDING_DIMS` | Embeddings are off unless `EMBEDDING_PROVIDER=openai|voyage` is set and that key exists (1024 dims, batches of 64). Otherwise the provider is "none", `embedQuery` returns null, and search is keyword and symbol only. |
| `github.ts` | `parseGithubUrl(input)` | Accepts public GitHub repository URLs only. |
| `config.ts` | `loadConfig(env)`, type `Config` | Zod-validated runtime config. Empty strings count as unset. Errors name variables, never values. Called once at startup. |
| `response-cache.ts` | `responseCache` (middleware), `invalidateRepoCache(repoId)` | In-memory cache for read-only repo GETs. Keyed by repo generation, so re-indexing invalidates old entries. 10 min TTL, 300 entries, 32 MB total, 2 MB per response (larger ones are served, not stored). Least recently used eviction. 200 responses only. Memory only, per process. |
| `auth.ts` | `requireApiToken(secret)`, `tokenMatches(supplied, expected)`, `TOKEN_HEADER` | Shared-secret gate. Header `x-codexiq-token`, constant-time compare (SHA-256 then `timingSafeEqual`). Off when the secret is unset. `/health` and `/readyz` are always open. |
| `rate-limit.ts` | `createRateLimiter(opts)`, `rateLimit(opts)` | Fixed-window per-IP limiter (memory only). Returns 429 with `Retry-After`. |

## Depends on
`@prisma/client`, `zod`, `express` (types), provider env vars listed in `AGENTS.md`.

## Used by
`index.ts`, `routes/repos.ts`, `chat/rag.ts`, `analysis/docs.ts`, `search/hybrid.ts`, `indexer/embed-store.ts`, `tests/`.

## Contracts
- A new env var is added to `config.ts` (if read at startup), `.env.example`, `compose.preview.yml` and `docs/DEPLOY.md`.
- Rate limits are per instance. Multiple API instances need a shared store first.

## Last updated
2026-12-20: added `auth.ts` and `API_SHARED_SECRET` (optional, 16+ chars) in `config.ts`.
2026-12-19: added `config.ts` and `rate-limit.ts` for production readiness.
2026-12-19: added `response-cache.ts`.
2026-12-20: embeddings are opt-in.
2026-12-20: added `purge.ts` and `REPO_TTL_HOURS` in `config.ts`.

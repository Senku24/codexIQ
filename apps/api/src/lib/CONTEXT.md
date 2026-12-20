# CONTEXT: apps/api/src/lib

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Shared API helpers: database client, provider selection, GitHub access, config, rate limiting.

## Contents
| File | Export | Role |
|------|--------|------|
| `prisma.ts` | `prisma` | Prisma client singleton. |
| `llm.ts` | `getLlmProvider()`, `llmConfigured()`, `complete({system,user,maxTokens})` | Chat provider. OpenAI by default (requires `OPENAI_CHAT_MODEL`, sends `reasoning_effort: "low"`). Anthropic as fallback. 45 s timeout. |
| `purge.ts` | `purgeExpiredRepos(now?)`, `startPurgeTimer()`, `expiryFrom(finishedAt, hours)`, `timeLeft(expiresAt, now?)` | Deletes (cascading) repos past `expiresAt`, repos with no owner (pre-accounts), and repos stuck pending or indexing over 2 h. Runs at startup, every 10 min, and on `POST /internal/purge`. `expiryFrom` returns null when retention is 0. |
| `quota.ts` | `subjectOf(githubId)`, `evaluateImportQuota(dates, limit, now)`, `importQuota`, `reserveImport`, `finishImport` | Import quota ledger. `subject` is a SHA-256 of the GitHub id. Rolling 24 h window over `started` and `succeeded` events; `failed` does not count. `reserveImport` checks and records in one transaction under a Postgres advisory lock. Deleting repos or the account never refunds quota. |
| `quota.ts` (AI) | `evaluateAiCaps`, `reserveAiCall(subject, caps)`, `aiCallsToday`, `utcDay` | Same file as above. AI calls per user and UTC day in `usage_days`; the global ceiling is the sum over the day, checked under one advisory lock. A reserved call that later fails still counts. |
| `identity.ts` | `requireUser(opts)`, `parseBlockedLogins`, `forgetUser`, `USER_ID_HEADER`, `USER_LOGIN_HEADER`, type `AuthUser` | Sets `req.user` from the forwarded GitHub id and login (validated), upserting the `User` row (5 min cache). Blocked logins get 403. With no secret configured there is one local user (id 0). Skips `/health`, `/readyz`, `/internal/*`. |
| `embeddings.ts` | `getEmbeddingProvider()`, `embeddingsConfigured()`, `embedQuery(text)`, `embedDocuments(entries)`, `vectorToSql(vec)`, `EMBEDDING_DIMS` | Embeddings are off unless `EMBEDDING_PROVIDER=openai|voyage` is set and that key exists (1024 dims, batches of 64). Otherwise the provider is "none", `embedQuery` returns null, and search is keyword and symbol only. |
| `github.ts` | `parseGithubUrl(input)` | Accepts public GitHub repository URLs only. |
| `config.ts` | `loadConfig(env)`, `getConfig()`, type `Config` | Zod-validated runtime config. Empty strings count as unset. Errors name variables, never values. `getConfig()` memoises it for code outside request handlers. Includes `RETENTION_HOURS` (24), `IMPORTS_PER_DAY` (1), `BLOCKED_GITHUB_LOGINS`, `AI_ENABLED` (true), `AI_CHATS_PER_USER_PER_DAY` (15), `AI_DAILY_CALL_CAP` (200). |
| `response-cache.ts` | `responseCache` (middleware), `invalidateRepoCache(repoId)` | In-memory cache for read-only repo GETs. Keyed by repo generation and user id (a hit skips the ownership check), so re-indexing invalidates old entries. 10 min TTL, 300 entries, 32 MB total, 2 MB per response (larger ones are served, not stored). Least recently used eviction. 200 responses only. Memory only, per process. |
| `auth.ts` | `requireApiToken(secret)`, `tokenMatches(supplied, expected)`, `TOKEN_HEADER`, `OPEN_PATHS` | Shared-secret gate. Header `x-codexiq-token`, constant-time compare (SHA-256 then `timingSafeEqual`). Off when the secret is unset. `/health` and `/readyz` are always open. |
| `rate-limit.ts` | `createRateLimiter(opts)`, `rateLimit(opts)` | Fixed-window limiter keyed by user id, else IP (memory only). Returns 429 with `Retry-After`. |

## Depends on
`@prisma/client`, `zod`, `express` (types), provider env vars listed in `AGENTS.md`.

## Used by
`index.ts`, `routes/repos.ts`, `chat/rag.ts`, `analysis/docs.ts`, `search/hybrid.ts`, `indexer/embed-store.ts`, `tests/`.

## Contracts
- A new env var is added to `config.ts` (if read at startup), `.env.example`, `compose.preview.yml` and `docs/DEPLOY.md`.
- Rate limits are per instance. Multiple API instances need a shared store first.

## Last updated
2026-12-21: v3. Added `quota.ts`, `identity.ts`; rewrote `purge.ts` (uses `expiresAt`); `REPO_TTL_HOURS` replaced by `RETENTION_HOURS`.
2026-12-20: added `auth.ts` and `API_SHARED_SECRET` (optional, 16+ chars) in `config.ts`.
2026-12-19: added `config.ts` and `rate-limit.ts` for production readiness.
2026-12-19: added `response-cache.ts`.
2026-12-20: embeddings are opt-in.
2026-12-20: added `purge.ts` and `REPO_TTL_HOURS` in `config.ts`.

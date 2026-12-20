# CONTEXT: tests

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Unit-level regression suite on Node's built-in test runner.

## Contents
| File | Role |
|------|------|
| `production.test.ts` | Config, rate limit, shared-secret gate, plus v3: import quota window, retention expiry, AI caps and UTC day, blocked logins, web sign-in gate (`isPublicPath`, `safeCallback`, `authConfigured`), and a scan that the web source never reads AI provider keys. Original five tests: config defaults and empty-string handling; config errors name variables without echoing values; rate limiter windows and key independence; shared-secret gate (off without a secret, 401 without or with a wrong token, probes open); `API_SHARED_SECRET` length check. Imports `apps/api/src/lib/{config,rate-limit,auth}.ts`. |
| `core.test.ts` | Nine tests: (1) import resolution: path aliases, ESM `.js` to `.ts`, re-exports, dynamic imports, component detection; (2) framework entry files are not dead-code candidates; (3) GitHub URL normalization and rejection; (4) walker excludes `.env*` and symlinks; (5) SARIF path and line parsing; (6) reverse impact terminates on cycles; (7) dynamic routes and duplicate citations; (8) large functions are split into line windows; (9) provider selection: OpenAI preferred, overrides honoured. |

## Depends on
`apps/api/src/indexer/{parse,walk}.ts`, `apps/api/src/lib/{github,llm,embeddings}.ts`, `apps/api/src/analysis/deadcode.ts`, `apps/web/src/lib/review.ts`.

## Used by
`npm test` (root script: `node --import tsx --test tests/*.test.ts`), CI, Dockerfile build stage.

## Contracts
Tests must not call live providers or the network. Restore any env var they change.

## Last updated
2026-12-21: v3 tests (quota, retention, AI caps, web gate, key scan). Suite is 29 tests.
2026-12-20: production tests cover the shared-secret gate.
2026-12-19: added production tests (config and rate limit).
2026-12-19: added `flows.test.ts` (user flow page detection and link resolution, 2 tests). Total 14 tests.

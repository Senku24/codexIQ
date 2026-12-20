# CodexIQ v3 plan: accounts, quotas, retention, AI-key protection

Status: implemented on branch `v3` (2026-12-21). Deviations: one `calls` counter covers chats and polish; the web app keeps no basic auth; `RETENTION_HOURS` replaces `REPO_TTL_HOURS`; `ImportEvent` and `UsageDay` are keyed by a hash of the GitHub id with no foreign key.

## Context

v2 is live (Vercel web + Render free API + Neon). Its only access control is one shared basic-auth password, and the API has no notion of users: every repo, chat and file is visible to everyone who can log in, and all routes look repos up by id only (`prisma.repo.findUnique({ where: { id } })` in about 15 places in `apps/api/src/routes/repos.ts`). That blocks letting real people in. v3 adds sign-in, per-user ownership, a one-repo-per-day quota, visible auto-deletion and caps on AI spend, using only resources we already have (Vercel, Render, Neon). The only new thing to create is a free GitHub OAuth app.

Decisions (from you): **GitHub sign-in**, **24 h retention**, **open to any GitHub user, bounded by quotas**.

## Cross-check: is auto-delete implemented?

Partly. The code exists but is **off in production**, and users are not told.

| Piece | State today |
|-------|-------------|
| Purge job | `apps/api/src/lib/purge.ts`: deletes `ready`/`failed` repos with `updatedAt` older than `REPO_TTL_HOURS`; cascades to files, symbols, edges, routes, chunks, chats, messages. Runs at boot and every 10 min, in-process. |
| Setting | `REPO_TTL_HOURS=0` on Render, so **nothing is ever deleted**. |
| Manual delete | Works: `DELETE /repos/:id` and the two-step `DeleteRepoButton`. Blocked while indexing (409). |
| Notice to users | None. Footer says clones are removed after indexing, which is true only of the temporary clone, not the stored source in `files.content`. |
| Gaps | No test for `purgeExpiredRepos`. Keyed on `updatedAt`, so an update would silently extend life. On Render free the timer only runs while awake (it does run once at boot). Pending/indexing repos stuck forever are never purged. |

v3 fixes all of these (see Retention).

## Design

```
Browser ─▶ Vercel: Auth.js (GitHub login, signed cookie) ─▶ /api proxy
   adds x-codexiq-token (shared secret) + x-codexiq-user-id / -login
                       ─▶ Render API: trusts identity headers only when the secret matches
                       ─▶ Neon
```

- The API stays private behind the existing shared-secret gate (`apps/api/src/lib/auth.ts`). The proxy proves who the user is; the API trusts the headers only because the secret verified. No JWT parsing in the API.
- Basic auth (`apps/web/src/middleware.ts`) is replaced by a session check. The landing page and SEO files stay public; `/repos/*` and `/api/*` require a session.
- Auth.js v5 (`next-auth@5`) with the GitHub provider and **JWT sessions** (no adapter, no session tables). Edge-safe config split (`auth.config.ts`) so middleware can use it.

## Phase 1: Database (additive Prisma migration, forward-only)

| Change | Detail |
|--------|--------|
| `User` | `id` cuid, `githubId` unique, `login`, `avatarUrl?`, `createdAt`, `lastSeenAt` |
| `Repo.ownerId` | FK to `User`, **nullable** at first so the migration is non-destructive. Ownerless v2 repos are never served and are purged on the first run. `@@unique([ownerId, githubUrl])` replaces the global dedup by URL. |
| `Repo.expiresAt` | set when indexing finishes: `now + RETENTION_HOURS` (default 24). Not touched by updates. |
| `ImportEvent` | quota ledger: `id`, `userId`, `githubUrl`, `createdAt`, `outcome` (`started`/`succeeded`/`failed`). Separate from `Repo` so deleting a repo does not refund the quota. |
| `UsageDay` | `userId`, `day` (UTC date), `chats`, `polishes`; unique(`userId`,`day`). Global spend is `SUM` over a day. |

## Phase 2: API (`apps/api/src`)

1. **Identity middleware** (`lib/auth.ts`, new `requireUser`): after the token gate, read `x-codexiq-user-id` and `x-codexiq-user-login`, upsert `User`, set `req.user`. 401 if missing (except `/health`, `/readyz`, and `/internal/purge` which uses only the token).
2. **Ownership in one place**: `reposRouter.param("id", ...)` loads the repo with `{ id, ownerId: req.user.id }` and 404s otherwise (never 403, so ids are not probeable). Remove the per-handler `findUnique` duplication where practical. `GET /repos` filters by owner. Chat/doc/search/file routes inherit the check.
3. **One import per day** (`POST /repos`): in one transaction, count the user's `ImportEvent` rows in the last 24 h with outcome `started` or `succeeded`; if 1 or more, return **429 with `retryAt`** (the oldest event + 24 h). Otherwise insert `started`. The pipeline marks it `succeeded` on `ready`; on failure it marks `failed`, which **does not count**, so a broken import can be retried. Rolling 24 h window, not calendar day. Keep the existing 2-concurrent-import cap.
4. **Per-user rate limit**: change the key in `lib/rate-limit.ts` from `req.ip` to `req.user.id` (fixes the shared-proxy-IP weakness noted in v2).
5. **Account endpoints**: `GET /me` (login, quota used/reset time, AI usage today, retention hours) and `DELETE /me` (deletes the user's repos and the user row; keeps `ImportEvent` rows keyed by `githubId` hash so deleting the account does not reset the quota).
6. **Allowed login filter** not needed (open access), but keep `BLOCKED_GITHUB_LOGINS` env as an abuse kill switch.

## Phase 3: Retention (auto-delete users can see)

- Purge by `expiresAt < now`, plus ownerless repos, plus repos stuck in `pending`/`indexing` for over 2 h. Extend `purgeExpiredRepos` in `lib/purge.ts`; add `RETENTION_HOURS` (default 24) and set `REPO_TTL_HOURS` only as a legacy fallback.
- **Reliable on the free tier**: besides boot + 10-minute timer, add `POST /internal/purge` (token-only) and a **Vercel Cron** (`apps/web/vercel.json`, daily on Hobby) calling `/api/cron/purge`, which checks `CRON_SECRET` and forwards with the shared secret. A sleeping API is woken and purges.
- **Users are told**: import form text ("Imported code is stored for 24 hours, then deleted automatically. You can delete it any time."), a banner on each repo page with the exact expiry ("Deletes automatically in 17 h 40 m"), repo cards showing the expiry, and a footer/`/privacy` page stating what is stored (source text, symbols, chats, GitHub id and login) and for how long. Fix the misleading footer sentence.
- **Manual delete** stays (two-step button); add "Delete all my data" on an account menu calling `DELETE /me`.
- Tests for purge (none exist today).

## Phase 4: Web (`apps/web/src`)

- Add `auth.ts`, `auth.config.ts`, `app/api/auth/[...nextauth]/route.ts`, `app/login/page.tsx` ("Sign in with GitHub").
- Replace `middleware.ts` basic auth with a session check and redirect to `/login`. Keep the API proxy (`app/api/[...path]/route.ts`) but verify the session and attach identity headers; reject without a session.
- Server components (`app/page.tsx`, `app/repos/[id]/page.tsx`) need the user: add a server-only helper (`lib/api-server.ts`) that reads `auth()` and sends the identity headers, so shared `api.ts` stays client-safe.
- UI: user menu (avatar, sign out, delete my data), "1 of 1 imports used today, resets at HH:MM" with the import button disabled when exhausted, AI usage line, expiry banner and card badges, friendly 429 messages.
- Remove `BASIC_AUTH_USER/PASSWORD` once sign-in works (keep the 503-when-misconfigured behaviour for missing `AUTH_SECRET`).

## Phase 5: Protecting the AI key (demo-grade)

1. **Key stays server-side**: only on Render (never Vercel, never `NEXT_PUBLIC_*`, never logged). Add a test that fails if any `*KEY*`/`OPENAI` name is read in `apps/web` client code.
2. **Provider-side limits (you do this, 5 minutes)**: create a **dedicated OpenAI project and key** for the demo, restrict it to the chat completions endpoint and the one model, set a **hard monthly budget (for example $5)** with an alert, and rotate or delete the key after the demo.
3. **App-side caps**: login required for every AI path; per-user daily chat cap (default 15, `AI_CHATS_PER_USER_PER_DAY`); **global daily cap** (default 200 calls, `AI_DAILY_CALL_CAP`) checked against `UsageDay`; kill switch `AI_ENABLED=false`; doc-polish counts as a chat; `maxTokens` 2048 down to 800 in `chat/rag.ts`; keep history at 6 messages and 8000-char input limit; embeddings stay off (`EMBEDDING_PROVIDER` unset), so the one-import quota also bounds spend.
4. **No leakage**: provider errors are replaced by generic messages (already true for most routes; verify `runChat`), prompts and answers never logged, access log stays path-only.
5. **Prompt-injection hygiene** already in the system prompt (repo text is untrusted, no tools are exposed), so the model cannot exfiltrate the key.

## Rollout and manual steps (you)

1. **GitHub OAuth app** (free): GitHub, Settings, Developer settings, OAuth Apps, New. Homepage `https://codexiq.paulnixon.in`; add two callback URLs (GitHub allows up to 10): `https://codexiq.paulnixon.in/api/auth/callback/github` and `https://codexiq-beta.vercel.app/api/auth/callback/github` (the old Vercel address stays live and Auth.js builds the callback from the host the user visited). Give me the Client ID in chat; put the **Client Secret** into Vercel yourself as `AUTH_GITHUB_SECRET`.
2. **Vercel env** (I set non-secrets, you set secrets): `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `AUTH_SECRET` (I generate and set without printing), `AUTH_TRUST_HOST=true`, `CRON_SECRET`, and `NEXT_PUBLIC_SITE_URL=https://codexiq.paulnixon.in` (build-time; sets the canonical URL, sitemap and share image).
3. **Render env**: `WEB_ORIGIN=https://codexiq.paulnixon.in` (already changed), `RETENTION_HOURS=24`, `AI_*` caps; remove the `REPO_TTL_HOURS=0` override.
4. **OpenAI**: dedicated project key and budget as above, then `OPENAI_API_KEY` + `OPENAI_CHAT_MODEL` in Render (you).
5. Deploy order: merge to `main`, Render deploy (migration runs on boot, additive), Vercel deploy, then sign in with GitHub and run the checks below. Rollback: redeploy the previous builds; the migration is additive so v2 keeps working.

## Files (representative)

API: `prisma/schema.prisma` + new migration, `lib/auth.ts`, `lib/purge.ts`, `lib/rate-limit.ts`, `lib/config.ts`, new `lib/quota.ts`, `routes/repos.ts`, new `routes/me.ts`, `indexer/pipeline.ts` (mark succeeded/failed, set `expiresAt`), `chat/rag.ts`, `index.ts`. Web: `middleware.ts`, new `auth.ts`/`auth.config.ts`/`app/login`/`app/api/auth`/`app/api/cron/purge`, `app/api/[...path]/route.ts`, `lib/api-server.ts`, `components/import-form.tsx`, `delete-repo-button.tsx`, repo browser banner, `layout.tsx` footer, `vercel.json` (cron). Docs: `.env.example`, `compose.preview.yml`, `docs/DEPLOY.md` (accounts, retention, AI cap sections; keep the data-disclosure rule), `docs/ASSESSMENT.md` P0 status, `README.md`, and every touched folder's `CONTEXT.md` (AGENTS.md rule).

Reuse: shared-secret gate and `tokenMatches` (`lib/auth.ts`), `createRateLimiter` (`lib/rate-limit.ts`), `purgeExpiredRepos`/`startPurgeTimer`, `invalidateRepoCache`, `DeleteRepoButton`, the web `/api` proxy, and the `route()` wrapper in `routes/repos.ts`.

## Verification

- **Unit (node:test)**: quota window (1/day, failed import refunds, delete does not refund, window rolls), purge (expired, ownerless, stuck, not-yet-expired kept), token+identity middleware, AI caps, secret not in client bundle.
- **Integration on local Postgres** (`docker compose up -d`, API and web running): two users cannot read, search, chat in or delete each other's repos even with the exact id (expect 404); second import within 24 h returns 429 with `retryAt`; failed import (bad URL/missing repo) leaves quota unused; `DELETE /me` removes everything; cron route rejects without `CRON_SECRET`.
- **Build**: `npm test`, `npm run build`, `docker build -f Dockerfile.api .`.
- **Production smoke**: logged-out `/repos/x` and `/api/repos` redirect or 401; sign in with GitHub; one import succeeds, a second says "resets at ..."; expiry banner shows; manual delete works; after 24 h (or with `RETENTION_HOURS=1` temporarily) the repo disappears; chat respects the daily cap; OpenAI dashboard shows spend under the budget.

## Risks and notes

- Render free sleeps, so the first request after idle is slow and in-flight imports can be lost (a lost import is `failed` and refunds the quota).
- Anyone with a GitHub account can try the demo; caps bound cost, and the kill switch plus the OpenAI hard budget are the backstop.
- Neon free storage is small; 24 h retention plus a one-repo-per-user-per-day limit keeps it bounded.
- Auth.js v5 is tagged beta; pin the exact version.

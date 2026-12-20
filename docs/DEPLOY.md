# Private preview runbook

This build targets one trusted developer, one API process and public GitHub inputs. All authenticated clients share repositories and chat history. Keep it behind the gateway. The API does not authenticate direct traffic. Do not invite customers, use private source, or expose ports 3000, 4000 or 5432.

## Local checkout

Use Node 22, npm, Git, and Docker Compose. From the repository root run these commands on a **fresh database**.

```sh
cp .env.example apps/api/.env
npm ci
npm run db:generate
npm run db:up
# Wait for the Postgres container to be healthy
docker compose ps
npm exec -w apps/api -- prisma migrate deploy
npm test
npm run build
npm run dev
```

Open http://localhost:3000 and import a small public JS/TS repository. Reimport old indexes to regenerate edges. The development database uses published local credentials and is bound to loopback. The initial migration assumes an empty database. If you used db push on the original prototype, keep a backup and use a separate new database for this preview. Do not reset or mark an existing database as migrated without a schema comparison. The new schema adds repos.commit_sha.

## One-host preview

1. Use a Linux host with Docker Compose, GitHub egress and a DNS name pointing at it. Start with enough memory for two Node builds plus the database. Allow inbound TCP 80 and 443 for Caddy and restrict administrative access. Use a fresh deployment directory. Only the gateway publishes ports.
2. In the project root create a private .env with mode 600. The database is Neon, so set the two Neon URLs (pooled for DATABASE_URL, direct for DIRECT_URL). Generate the gateway hash interactively with `docker run --rm -it caddy:2-alpine caddy hash-password`. Keep the plaintext gateway password in a password manager. Single-quote the hash so Compose preserves dollar signs.

```dotenv
DOMAIN=code.example.com
DATABASE_URL='postgresql://USER:PASSWORD@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require&pgbouncer=true'
DIRECT_URL='postgresql://USER:PASSWORD@ep-xxxx.REGION.aws.neon.tech/neondb?sslmode=require'
PASSWORD_HASH='replace_with_bcrypt_hash'
```

3. Leave AI keys unset for the first test. To enable OpenAI set OPENAI_API_KEY and OPENAI_CHAT_MODEL to a chat model enabled on your account; OPENAI_EMBEDDING_MODEL defaults to text-embedding-3-small. Embeddings are off by default; set EMBEDDING_PROVIDER=openai (or voyage) to turn them on, then reimport repositories to create vectors. Use LLM_PROVIDER to force a chat provider. Anthropic (ANTHROPIC_API_KEY, ANTHROPIC_MODEL) and Voyage (VOYAGE_API_KEY) remain supported. Only enable providers after reviewing source disclosure and setting spend limits. Embedding sends chunks, chat sends excerpts and conversation history, and document polishing sends a draft. Filename filters cannot remove all sensitive information.
4. Optional settings. `TRUST_PROXY` (default 1) is the number of proxy hops whose client IP is trusted for rate limits. `RATE_LIMIT_PER_MINUTE` (default 20) limits imports, chats and README generation per client IP. Leave both unset for the preview. `REPO_TTL_HOURS` (default 0, off) deletes ready or failed repositories, with all their stored files, symbols and chats, once they are that many hours old. A repository can also be deleted from its workspace.
5. Run the following commands. The preview uses its own database volume. Caddy handles TLS and HTTP Basic authentication. The browser calls /api on the same origin. Server rendering calls the internal API. The API runs migrations before listening.

```sh
docker compose -f compose.preview.yml config --quiet
docker compose -f compose.preview.yml up -d --build
docker compose -f compose.preview.yml ps
docker compose -f compose.preview.yml logs --tail=100 api gateway
curl -I https://code.example.com/
curl -u developer https://code.example.com/api/health
curl -u developer https://code.example.com/api/readyz
```

6. Check that anonymous requests to both the home page and /api/repos return 401. Use the developer account for the health request. Verify a real import, commit link, dependency map, component jump, search, chat citation, report upload and reimport. Try an unavailable repository and confirm a failed job leaves analysis locked. Check provider-backed results with a small non-sensitive repository before enabling keys for larger projects.
7. Before upgrades, stop new imports and back up the database with the command below. Store the dump outside the project. Test restoring into a disposable database. Keep the previous source revision and environment. If the migration is incompatible, restore the backup to a fresh volume and switch back to the previous build. Do not remove existing volumes until the replacement passes smoke tests.

```sh
umask 077
# Neon keeps point-in-time restore. For a file copy, run pg_dump from a machine with PostgreSQL 16 client tools:
pg_dump --format=custom --no-owner "$DIRECT_URL" > ../codexiq-backup.dump
```

Imports are limited to two concurrent jobs per instance. Walk limits apply after clone. Preview tmpfs is bounded and includes Git objects and working files. The original repository's committed npm caches can exceed this budget. Use a clean branch or a small fixture. Incomplete jobs are marked failed on restart. Reimport to retry. Reindexing currently replaces live files and can invalidate earlier chat links.


## Vercel and Render

Same trust model as the one-host preview: one trusted developer, public repositories, one API instance. Do not invite customers or index private source.

```
Browser ──▶ Vercel (GitHub sign-in, /api proxy) ──x-codexiq-token + user id──▶ Render API ──▶ Neon
```

- The browser only calls the Vercel origin. `/api/*` is a server-side proxy (`apps/web/src/app/api/[...path]/route.ts`). The Render URL is never called from a browser.
- Sign-in is GitHub through Auth.js (`apps/web/src/auth.ts`). `apps/web/src/middleware.ts` lets only the landing page, `/login`, `/privacy`, SEO files, `/api/auth/*` and `/api/cron/*` through without a session. On Vercel it answers 503 until `AUTH_SECRET`, `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET` are set.
- The proxy checks the session again and sends the GitHub id and login to the API as `x-codexiq-user-id` and `x-codexiq-user-login`. The API trusts them only because the shared secret matched. Every repository belongs to one user and other users get 404.
- The API requires `API_SHARED_SECRET` in the `x-codexiq-token` header on every route except `/health` and `/readyz`. Direct hits on the Render URL get 401.
- Limits are per signed-in user: one import per rolling 24 hours (`IMPORTS_PER_DAY`, failed imports do not count), `RATE_LIMIT_PER_MINUTE` requests, and AI answers per day (`AI_CHATS_PER_USER_PER_DAY`, and `AI_DAILY_CALL_CAP` for everyone). Deleting a repository or the account does not give the import back.
- Retention: a repository is deleted `RETENTION_HOURS` (24) after indexing finishes, with its files, symbols, chats and messages. The API purges at boot and every 10 minutes while awake, and a daily Vercel Cron (`/api/cron/purge`, needs `CRON_SECRET`) calls `POST /internal/purge` so it also runs when the API sleeps. Repositories from before accounts existed, and imports stuck for over 2 hours, are purged too. Users see the deadline on the repository page and `/privacy`.
- Stored per user: GitHub numeric id and username, a hash of the id in the limit counters, repositories and chats until they expire. No email, password or GitHub token.
- Run exactly one Render instance. The free plan works for a demo but sleeps after about 15 minutes idle (the first request takes 30 to 60 seconds) and kills running imports (a lost import is marked failed and does not use the daily limit). Starter or higher stays awake. Move to Standard (2 GB) if large imports run out of memory.
- The proxy allows 60 seconds per request (Vercel `maxDuration`). A slow chat answer can time out with a 504.

### Variables

| Where | Name | Value |
|-------|------|-------|
| Render | `DATABASE_URL` | Neon pooled URL (`-pooler`, `?sslmode=require&pgbouncer=true`) |
| Render | `DIRECT_URL` | Neon direct URL (no `-pooler`, `?sslmode=require`), used by `prisma migrate deploy` |
| Render | `API_SHARED_SECRET` | Generated by `render.yaml` (16+ characters) |
| Render | `RETENTION_HOURS`, `IMPORTS_PER_DAY` | `24` and `1` (defaults) |
| Render | `AI_ENABLED`, `AI_CHATS_PER_USER_PER_DAY`, `AI_DAILY_CALL_CAP` | `true`, `15`, `200`. Set `AI_ENABLED=false` to stop all paid AI calls at once |
| Render | `BLOCKED_GITHUB_LOGINS` | Optional comma-separated logins to refuse |
| Render | `WEB_ORIGIN` | Public site URL (the custom domain), no trailing slash |
| Render | AI keys (optional) | `OPENAI_API_KEY`, `OPENAI_CHAT_MODEL`, see the AI section above for disclosure |
| Vercel | `INTERNAL_API_URL` | Render service URL, for example `https://codexiq-api.onrender.com` |
| Vercel | `NEXT_PUBLIC_API_URL` | `/api` |
| Vercel | `API_SHARED_SECRET` | Same value as on Render |
| Vercel | `AUTH_SECRET` | Random 32+ bytes (`openssl rand -base64 32`) |
| Vercel | `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | From a GitHub OAuth app. Callback URL `https://<site>/api/auth/callback/github` |
| Vercel | `CRON_SECRET` | Random string. Vercel Cron sends it as a Bearer token to `/api/cron/purge` |

`NEXT_PUBLIC_SITE_URL` should be the public site URL (the custom domain). It is read at build time. When unset, the Vercel production domain is used. In the GitHub OAuth app add one callback URL per host people use: `https://<custom domain>/api/auth/callback/github`, and the `*.vercel.app` one while that address stays live.

### Steps

1. Neon: create a Postgres 16 project and a fresh database. Copy the pooled and direct URLs.
2. Push the branch to GitHub. Render and Vercel deploy from it.
3. Render: New Blueprint from the repository (`render.yaml`). Enter `DATABASE_URL`, `DIRECT_URL` and `WEB_ORIGIN`. Wait for `/readyz` to pass. The API applies migrations on boot.
4. Vercel: import the repository, set Root Directory to `apps/web` and keep "Include source files outside of the Root Directory" on. `apps/web/vercel.json` installs from the repository root. Add the variables above and deploy.
5. Set `WEB_ORIGIN` on Render to the final Vercel URL and redeploy the API if it changed.
5a. GitHub: Settings, Developer settings, OAuth Apps, New. Homepage is the Vercel URL, callback as in the table. Put the client id and secret in Vercel.
6. Check: signed-out `/repos/x` redirects to `/login` and `/api/repos` returns 401. The Render URL without the token returns 401 on `/repos`, and 200 on `/readyz`. Sign in with GitHub, import a small public JS or TS repository, and open the graph, search and chat.

### Protecting the AI key

- The key lives only on Render. It is never set on Vercel, never prefixed `NEXT_PUBLIC_`, and never logged. A test fails if the web source reads any provider key.
- In the OpenAI dashboard create a dedicated project and key for the demo, allow only the chat endpoint and the one model, set a hard monthly budget (for example 5 USD) with an email alert, and delete or rotate the key after the demo. This is the real backstop.
- In the app: only signed-in users can reach AI. `AI_CHATS_PER_USER_PER_DAY` (15) and `AI_DAILY_CALL_CAP` (200) count chat answers and README polish per UTC day; over a limit the answer is search results with a notice. `AI_ENABLED=false` switches paid calls off without a redeploy of the web app. Answers are capped at 800 tokens and embeddings stay off unless `EMBEDDING_PROVIDER` is set.
- Provider errors are replaced by a generic message, and prompts and answers are not logged.

### Operations

- Upgrade: merge to the deploy branch. Both hosts redeploy. Migrations run on API start and only move forward.
- Rollback: redeploy the previous build on each host. If a migration is incompatible, restore the Neon backup (point-in-time restore or `pg_dump "$DIRECT_URL"`).
- Rotate the shared secret: change `API_SHARED_SECRET` on Render and Vercel together, then redeploy both.

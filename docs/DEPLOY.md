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
Browser ──▶ Vercel (basic auth, /api proxy) ──x-codexiq-token──▶ Render API ──▶ Neon
```

- The browser only calls the Vercel origin. `/api/*` is a server-side proxy (`apps/web/src/app/api/[...path]/route.ts`). The Render URL is never called from a browser.
- `apps/web/src/middleware.ts` applies basic auth to every page and to `/api/*`. On Vercel it answers 503 until `BASIC_AUTH_USER` and `BASIC_AUTH_PASSWORD` are set.
- The API requires `API_SHARED_SECRET` in the `x-codexiq-token` header on every route except `/health` and `/readyz`. Direct hits on the Render URL get 401.
- The rate limit key is the proxy's address, so the limit is shared by all users of the site. Fine for one developer.
- Run exactly one Render instance. Use the Starter plan or higher. Free sleeps and kills running imports. Move to Standard (2 GB) if large imports run out of memory.
- The proxy allows 60 seconds per request (Vercel `maxDuration`). A slow chat answer can time out with a 504.

### Variables

| Where | Name | Value |
|-------|------|-------|
| Render | `DATABASE_URL` | Neon pooled URL (`-pooler`, `?sslmode=require&pgbouncer=true`) |
| Render | `DIRECT_URL` | Neon direct URL (no `-pooler`, `?sslmode=require`), used by `prisma migrate deploy` |
| Render | `API_SHARED_SECRET` | Generated by `render.yaml` (16+ characters) |
| Render | `WEB_ORIGIN` | Public Vercel URL, no trailing slash |
| Render | AI keys (optional) | `OPENAI_API_KEY`, `OPENAI_CHAT_MODEL`, see the AI section above for disclosure |
| Vercel | `INTERNAL_API_URL` | Render service URL, for example `https://codexiq-api.onrender.com` |
| Vercel | `NEXT_PUBLIC_API_URL` | `/api` |
| Vercel | `API_SHARED_SECRET` | Same value as on Render |
| Vercel | `BASIC_AUTH_USER`, `BASIC_AUTH_PASSWORD` | Site login |

`NEXT_PUBLIC_SITE_URL` is optional on Vercel (the production domain is used when unset).

### Steps

1. Neon: create a Postgres 16 project and a fresh database. Copy the pooled and direct URLs.
2. Push the branch to GitHub. Render and Vercel deploy from it.
3. Render: New Blueprint from the repository (`render.yaml`). Enter `DATABASE_URL`, `DIRECT_URL` and `WEB_ORIGIN`. Wait for `/readyz` to pass. The API applies migrations on boot.
4. Vercel: import the repository, set Root Directory to `apps/web` and keep "Include source files outside of the Root Directory" on. `apps/web/vercel.json` installs from the repository root. Add the variables above and deploy.
5. Set `WEB_ORIGIN` on Render to the final Vercel URL and redeploy the API if it changed.
6. Check: anonymous `GET /` and `/api/repos` return 401. The Render URL without the token returns 401 on `/repos`, and 200 on `/readyz`. Log in, import a small public JS or TS repository, and open the graph, search and chat.

### Operations

- Upgrade: merge to the deploy branch. Both hosts redeploy. Migrations run on API start and only move forward.
- Rollback: redeploy the previous build on each host. If a migration is incompatible, restore the Neon backup (point-in-time restore or `pg_dump "$DIRECT_URL"`).
- Rotate the shared secret: change `API_SHARED_SECRET` on Render and Vercel together, then redeploy both.

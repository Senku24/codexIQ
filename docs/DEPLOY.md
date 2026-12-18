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
2. In the project root create a private .env with mode 600. Generate a random hex DB password using `openssl rand -hex 32`. Generate the gateway hash interactively with `docker run --rm -it caddy:2-alpine caddy hash-password`. Keep the plaintext gateway password in a password manager. Single-quote the hash so Compose preserves dollar signs.

```dotenv
DOMAIN=code.example.com
DB_PASSWORD=replace_with_hex
PASSWORD_HASH='replace_with_bcrypt_hash'
```

3. Leave AI keys unset for the first test. To enable explanations set ANTHROPIC_API_KEY and ANTHROPIC_MODEL to an available model on your account. For semantic retrieval supply VOYAGE_API_KEY or OPENAI_API_KEY and reimport. Only enable providers after reviewing source disclosure and setting spend limits. Embedding sends chunks, chat sends excerpts and conversation history, and document polishing sends a draft. Filename filters cannot remove all sensitive information.
4. Run the following commands. The preview uses its own database volume. Caddy handles TLS and HTTP Basic authentication. The browser calls /api on the same origin. Server rendering calls the internal API. The API runs migrations before listening.

```sh
docker compose -f compose.preview.yml config --quiet
docker compose -f compose.preview.yml up -d --build
docker compose -f compose.preview.yml ps
docker compose -f compose.preview.yml logs --tail=100 api gateway
curl -I https://code.example.com/
curl -u developer https://code.example.com/api/health
```

5. Check that anonymous requests to both the home page and /api/repos return 401. Use the developer account for the health request. Verify a real import, commit link, dependency map, component jump, search, chat citation, report upload and reimport. Try an unavailable repository and confirm a failed job leaves analysis locked. Check provider-backed results with a small non-sensitive repository before enabling keys for larger projects.
6. Before upgrades, stop new imports and back up the database with the command below. Store the dump outside the project. Test restoring into a disposable database. Keep the previous source revision and environment. If the migration is incompatible, restore the backup to a fresh volume and switch back to the previous build. Do not remove existing volumes until the replacement passes smoke tests.

```sh
umask 077
docker compose -f compose.preview.yml exec -T postgres pg_dump -U codexiq -Fc codexiq > ../codexiq-backup.dump
```

Imports are limited to two concurrent jobs per instance. Walk limits apply after clone. Preview tmpfs is bounded and includes Git objects and working files. The original repository's committed npm caches can exceed this budget. Use a clean branch or a small fixture. Incomplete jobs are marked failed on restart. Reimport to retry. Reindexing currently replaces live files and can invalidate earlier chat links.

## iOS preview

The ios directory contains SwiftUI source and an XcodeGen spec. On a Mac with Xcode and XcodeGen installed, run the following.

```sh
cd ios
xcodegen generate
xcodebuild -project CodexIQ.xcodeproj -scheme CodexIQ -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
open CodexIQ.xcodeproj
```

Run in an iOS 17+ simulator and enter the deployed HTTPS origin without /api and the gateway password. Verify ready repository selection, file filtering, incoming and outgoing dependencies, chat, source jumps, sign-out and a failed login. This is a read-oriented companion. Imports and the interactive canvas remain web features. No model keys belong in the iOS app. Before TestFlight, replace shared credentials with user sessions, choose your own bundle ID and team, supply icons and privacy disclosures, test on physical devices, then archive and validate. No signed build is included.

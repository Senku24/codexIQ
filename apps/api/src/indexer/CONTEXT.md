# CONTEXT: apps/api/src/indexer

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Turns a cloned repository into files, symbols, edges, routes and chunks stored in Postgres. Runs in the API process (no queue).

## Contents
| File | Role |
|------|------|
| `pipeline.ts` | `runIndexJob(jobId, repoId)`. Phases and progress: cloning (5), walking (20 to 45), parsing (50 to 80), embedding (80 to 99), done (100). Any error sets phase `failed` with message. Reads `CLONES_DIR`, `MAX_REPO_BYTES` (50 MB default), `MAX_SOURCE_FILES` (5000 default). Shallow clone through simple-git. |
| `walk.ts` | `walkRepo(root, {maxFiles, maxBytes})` returns `WalkedFile[]`. Skips dirs in `SKIP_DIRS`, binary extensions, lockfiles and minified files. Honours `.gitignore`. Excludes sensitive names such as `.env*`. Ignores symlinks. Maps extensions to languages. |
| `parse.ts` | ts-morph parsing for TypeScript and JavaScript. Exports `parseRepoFiles(files)` returning `byPath`, `edges`, `parseErrors`. Extracts symbols (function, class, component when PascalCase and returns JSX, interface and others), import specifiers, Express routes with HTTP method and middleware names. Types: `ParsedSymbol`, `ParsedEdge`, `ParsedRoute`, `RepoParseResult`. |
| `resolve.ts` | `createResolver(files)`: in-memory module resolution. Uses nearest tsconfig or jsconfig `paths` and `baseUrl`, maps `.js` to `.ts`, handles directory index files. Executes no target code. |
| `chunk.ts` | `chunkRepoFiles` and `chunkFile`. Produces `CodeChunk` per symbol (`SymbolSlice`). Long symbols split into 40-line windows. Max 6000 chars per chunk. `contentKey` is a hash used to dedupe identical text. |
| `embed-store.ts` | `chunkAndEmbedRepo(repoId, onProgress)`. Writes chunks, then embeds through `lib/embeddings.ts` if a provider is configured. Returns `EmbedStats` with `provider`, `embeddedCount`, `skipped` and a reason when no key is set. |

## Depends on
`lib/prisma.ts`, `lib/embeddings.ts`, `simple-git`, `ts-morph`, `ignore`.

## Used by
`routes/repos.ts` (import), `search/hybrid.ts` (reads chunks), `analysis/deadcode.ts` and `analysis/docs.ts` (read stored files, symbols, edges).

## Contracts
- Writes the `files`, `symbols`, `edges`, `routes`, `chunks` tables. Reindexing replaces live rows and can invalidate earlier chat citations.
- Interrupted jobs are marked failed on startup (per docs/ASSESSMENT.md). Retry by reimporting.
- Vector dimension must stay 1024.

## Last updated
2026-12-21: `pipeline.ts` sets `Repo.expiresAt` (finish time plus `RETENTION_HOURS`) when a repo becomes ready.
2026-12-19: initial map.
2026-12-19: `pipeline.ts` calls `invalidateRepoCache` when an index job starts and when it ends (in `finally`).

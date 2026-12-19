# CONTEXT: apps/api/src/search

> AI-agent map. Read before changing. Keep in sync (rules in AGENTS.md).

## Purpose
Ranked retrieval over one repository's chunks, symbols and paths.

## Contents
| File | Role |
|------|------|
| `hybrid.ts` | `hybridSearch(repoId, query, {limit, context})` returns `{ hits, mode }`. Mode is `hybrid` when vectors are used, otherwise `keyword`. Sources: `keyword` (chunk text), `symbol` (symbol names), `path` (file paths), `vector` (pgvector cosine distance via raw SQL, similarity = 1 minus distance). `extractSearchTerms(query)` tokenises natural language and drops stop words. Exports `SearchHit` and `extractSearchTerms`. |

## Depends on
`lib/prisma.ts` (raw SQL with `$queryRawUnsafe`), `lib/embeddings.ts` (`embedQuery`, `embeddingsConfigured`, `getEmbeddingProvider`, `vectorToSql`).

## Used by
`routes/repos.ts` (`/:id/search`), `chat/rag.ts` (retrieval for chat).

## Contracts
- Raw SQL depends on table and column names in `apps/api/prisma/schema.prisma`.
- `SearchHit` shape is used by `chat/rag.ts` and returned to the web client.
- `source` values are a closed set: vector, keyword, symbol, path.

## Last updated
2026-12-19: vector mode now reports the configured provider (`getEmbeddingProvider()`), so OpenAI is labelled correctly.
2026-12-19: `hybrid.ts` loads file content once per distinct file (`loadContents`), not once per matching row. Path, symbol and keyword queries run in parallel. Query embeddings are cached (200 entries, `cachedQueryVector`).

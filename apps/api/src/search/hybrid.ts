import { prisma } from "../lib/prisma.js";
import {
  embedQuery,
  embeddingsConfigured,
  getEmbeddingProvider,
  vectorToSql,
} from "../lib/embeddings.js";

export type SearchHit = {
  chunkId: string;
  path: string;
  startLine: number;
  endLine: number;
  content: string;
  score: number;
  source: "vector" | "keyword" | "symbol" | "path";
  symbolName?: string | null;
  symbolKind?: string | null;
};

function snippet(content: string, max = 400): string {
  const lines = content.split("\n");
  // drop our // path header if present
  const body = lines[0]?.startsWith("// ")
    ? lines.slice(1).join("\n")
    : content;
  if (body.length <= max) return body;
  return body.slice(0, max) + "…";
}

const STOP = new Set([
  "a",
  "an",
  "the",
  "is",
  "are",
  "was",
  "were",
  "what",
  "where",
  "how",
  "does",
  "do",
  "did",
  "this",
  "that",
  "with",
  "from",
  "into",
  "about",
  "for",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "it",
  "its",
  "me",
  "my",
  "we",
  "you",
  "please",
  "show",
  "explain",
  "list",
  "find",
  "tell",
  "which",
  "who",
  "when",
  "can",
  "could",
  "would",
  "should",
  "any",
  "all",
  "code",
  "file",
  "files",
  "function",
  "functions",
  "class",
  "export",
  "exports",
  "implement",
  "implemented",
  "handled",
  "handle",
  "main",
  "project",
  "repo",
  "repository",
]);

/** Extract searchable tokens from natural language questions. */
export function extractSearchTerms(query: string): string[] {
  const terms: string[] = [];
  const seen = new Set<string>();

  const add = (t: string) => {
    const s = t.trim();
    if (s.length < 2) return;
    const key = s.toLowerCase();
    if (seen.has(key) || STOP.has(key)) return;
    seen.add(key);
    terms.push(s);
  };

  // Full query if short
  if (query.length <= 64) add(query);

  // Path-like: source/utilities.ts, ./foo/bar.js
  for (const m of query.matchAll(/[\w.@/-]+\.[a-zA-Z]{1,8}\b/g)) {
    add(m[0]);
    const base = m[0].split("/").pop();
    if (base) add(base);
  }

  // Identifiers: camelCase, PascalCase, snake_case
  for (const m of query.matchAll(/\b[A-Za-z_][A-Za-z0-9_]{2,}\b/g)) {
    add(m[0]);
  }

  // Quoted phrases
  for (const m of query.matchAll(/["'`]([^"'`]{2,})["'`]/g)) {
    add(m[1]);
  }

  return terms.slice(0, 12);
}

// Query embeddings are reused for repeated searches. Bounded, so memory stays small.
const QUERY_VECTOR_CACHE_MAX = 200;
const queryVectors = new Map<string, number[]>();

async function cachedQueryVector(q: string): Promise<number[] | null> {
  const hit = queryVectors.get(q);
  if (hit) return hit;
  const vec = await embedQuery(q);
  if (vec) {
    if (queryVectors.size >= QUERY_VECTOR_CACHE_MAX) {
      const oldest = queryVectors.keys().next().value;
      if (oldest !== undefined) queryVectors.delete(oldest);
    }
    queryVectors.set(q, vec);
  }
  return vec;
}

/**
 * Hybrid retrieval:
 * 1. Path / filename keyword matches (term tokens)
 * 2. Symbol name matches
 * 3. Chunk content ILIKE keyword
 * 4. pgvector cosine top-k (when embeddings exist)
 * Merge + dedupe by chunk id / path+range, cap results.
 */
export async function hybridSearch(
  repoId: string,
  query: string,
  options?: { limit?: number; context?: boolean },
): Promise<{
  hits: SearchHit[];
  mode: "hybrid" | "keyword";
  embeddingProvider: string;
}> {
  const budget = options?.context ? 2500 : 400;
  const q = query.trim();
  const limit = Math.min(options?.limit ?? 20, 50);
  if (!q) return { hits: [], mode: "keyword", embeddingProvider: "none" };

  const terms = extractSearchTerms(q);
  const hits: SearchHit[] = [];
  const seenChunk = new Set<string>();
  const seenRange = new Set<string>();

  const push = (h: SearchHit) => {
    const rangeKey = `${h.path}:${h.startLine}-${h.endLine}`;
    if (h.chunkId && seenChunk.has(h.chunkId)) return;
    if (seenRange.has(rangeKey) && h.source !== "vector") return;
    if (h.chunkId) seenChunk.add(h.chunkId);
    seenRange.add(rangeKey);
    hits.push(h);
  };

  // File contents are read once per distinct file, not once per matching row.
  const contentOf = new Map<string, string>();
  const loadContents = async (ids: string[]) => {
    const missing = [...new Set(ids)].filter((id) => !contentOf.has(id));
    if (missing.length === 0) return;
    const rows = await prisma.file.findMany({
      where: { id: { in: missing } },
      select: { id: true, content: true },
    });
    for (const r of rows) contentOf.set(r.id, r.content ?? "");
  };

  // --- Path matches ---
  const pathResults = await Promise.all(
    terms.map((term) =>
      prisma.file.findMany({
        where: {
          repoId,
          OR: [
            { path: { contains: term, mode: "insensitive" } },
            { path: { endsWith: term, mode: "insensitive" } },
          ],
        },
        take: 6,
        select: { id: true, path: true },
      }),
    ),
  );
  await loadContents(pathResults.flat().map((f) => f.id));
  terms.forEach((term, i) => {
    for (const f of pathResults[i]) {
      const basename = f.path.split("/").pop() ?? f.path;
      const tl = term.toLowerCase();
      const score =
        basename.toLowerCase() === tl
          ? 1.0
          : basename.toLowerCase().includes(tl)
            ? 0.92
            : f.path.toLowerCase().includes(tl)
              ? 0.88
              : 0.8;
      const content = contentOf.get(f.id) ?? "";
      push({
        chunkId: `path:${f.id}`,
        path: f.path,
        startLine: 1,
        endLine: Math.min(40, content.split("\n").length),
        content: content.slice(0, budget),
        score,
        source: "path",
      });
    }
  });

  // --- Symbol name matches ---
  const symbolResults = await Promise.all(
    terms.map((term) =>
      prisma.symbol.findMany({
        where: {
          file: { repoId },
          name: { contains: term, mode: "insensitive" },
        },
        take: 10,
        select: {
          id: true,
          name: true,
          kind: true,
          startLine: true,
          endLine: true,
          signature: true,
          fileId: true,
          file: { select: { path: true } },
        },
      }),
    ),
  );
  await loadContents(symbolResults.flat().map((s) => s.fileId));
  terms.forEach((term, i) => {
    for (const s of symbolResults[i]) {
      const lines = (contentOf.get(s.fileId) ?? "").split(/\r?\n/);
      const body = lines
        .slice(Math.max(0, s.startLine - 1), s.endLine)
        .join("\n");
      const exact = s.name.toLowerCase() === term.toLowerCase();
      push({
        chunkId: `sym:${s.id}`,
        path: s.file.path,
        startLine: s.startLine,
        endLine: s.endLine,
        content: snippet(body || s.signature || s.name, budget),
        score: exact ? 0.95 : 0.8,
        source: "symbol",
        symbolName: s.name,
        symbolKind: s.kind,
      });
    }
  });

  // --- Keyword over chunk content (prefer longer / path-like terms) ---
  const contentTerms = [...terms]
    .sort((a, b) => b.length - a.length)
    .slice(0, 5);
  // Keyword queries run in parallel: each one is a database round trip.
  const keywordResults = await Promise.all(
    contentTerms
      .filter((term) => term.length >= 3)
      .map((term) =>
        prisma.chunk.findMany({
          where: {
            file: { repoId },
            content: { contains: term, mode: "insensitive" },
          },
          take: 10,
          select: {
            id: true,
            content: true,
            startLine: true,
            endLine: true,
            file: { select: { path: true } },
            symbol: { select: { name: true, kind: true } },
          },
        }),
      ),
  );
  for (const keywordChunks of keywordResults) {
    for (const c of keywordChunks) {
      push({
        chunkId: c.id,
        path: c.file.path,
        startLine: c.startLine,
        endLine: c.endLine,
        content: snippet(c.content, budget),
        score: 0.7,
        source: "keyword",
        symbolName: c.symbol?.name,
        symbolKind: c.symbol?.kind,
      });
    }
  }

  // --- Vector similarity ---
  let mode: "hybrid" | "keyword" = "keyword";
  let embeddingProvider = "none";

  if (embeddingsConfigured()) {
    try {
      const vec = await cachedQueryVector(q);
      if (vec) {
        embeddingProvider = getEmbeddingProvider();
        const sqlVec = vectorToSql(vec);
        // cosine distance <=> ; similarity = 1 - distance
        const rows = await prisma.$queryRawUnsafe<
          {
            id: string;
            content: string;
            start_line: number;
            end_line: number;
            path: string;
            symbol_name: string | null;
            symbol_kind: string | null;
            distance: number;
          }[]
        >(
          `
          SELECT c.id, c.content, c.start_line, c.end_line, f.path,
                 s.name AS symbol_name, s.kind::text AS symbol_kind,
                 (c.embedding <=> $1::vector) AS distance
          FROM chunks c
          INNER JOIN files f ON f.id = c.file_id
          LEFT JOIN symbols s ON s.id = c.symbol_id
          WHERE f.repo_id = $2
            AND c.embedding IS NOT NULL
          ORDER BY c.embedding <=> $1::vector
          LIMIT $3
          `,
          sqlVec,
          repoId,
          12,
        );

        if (rows.length > 0) mode = "hybrid";

        for (const r of rows) {
          const sim = 1 - Number(r.distance);
          push({
            chunkId: r.id,
            path: r.path,
            startLine: r.start_line,
            endLine: r.end_line,
            content: snippet(r.content, budget),
            score: Math.max(0, Math.min(1, sim)),
            source: "vector",
            symbolName: r.symbol_name,
            symbolKind: r.symbol_kind,
          });
        }
      }
    } catch (err) {
      console.warn("[search] vector path failed:", err);
    }
  }

  // Sort: path/symbol boost first by source priority then score
  const sourceBoost: Record<SearchHit["source"], number> = {
    path: 0.15,
    symbol: 0.12,
    keyword: 0.05,
    vector: 0,
  };

  hits.sort(
    (a, b) =>
      b.score + sourceBoost[b.source] - (a.score + sourceBoost[a.source]),
  );

  return {
    hits: hits.slice(0, limit),
    mode,
    embeddingProvider,
  };
}

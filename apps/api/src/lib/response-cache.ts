import type { NextFunction, Request, Response } from "express";

/**
 * In-memory cache for read-only repo endpoints. Indexed repos rarely change, so these
 * responses are safe to reuse. Entries are keyed by a per-repo generation number, so a
 * re-index bumps the generation and any response computed earlier can never be served.
 */
const CACHEABLE = /^\/repos\/([^/?]+)\/(overview|files|symbols|graph|routes|deadcode|flows)(\?|$)/;
const MAX_ENTRIES = 300;
/** Total bytes held across all entries. Graph, deadcode and flows bodies can be megabytes. */
const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
/** Responses above this size are served but not stored. */
const MAX_ENTRY_BYTES = 2 * 1024 * 1024;
const TTL_MS = 10 * 60_000;

type Entry = { body: string; at: number; bytes: number };

// Map keeps insertion order, so the first key is the least recently used.
const entries = new Map<string, Entry>();
let totalBytes = 0;
const generations = new Map<string, number>();

function drop(key: string) {
  const e = entries.get(key);
  if (!e) return;
  totalBytes -= e.bytes;
  entries.delete(key);
}

function generation(repoId: string): number {
  return generations.get(repoId) ?? 0;
}

/** Call when a repo starts or finishes indexing. Drops its cached responses. */
export function invalidateRepoCache(repoId: string): void {
  generations.set(repoId, generation(repoId) + 1);
  for (const key of [...entries.keys()]) {
    if (key.startsWith(`${repoId}|`)) drop(key);
  }
}

function store(key: string, body: string) {
  const bytes = Buffer.byteLength(body);
  if (bytes > MAX_ENTRY_BYTES) return;
  drop(key);
  entries.set(key, { body, at: Date.now(), bytes });
  totalBytes += bytes;
  while (entries.size > MAX_ENTRIES || totalBytes > MAX_TOTAL_BYTES) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    drop(oldest);
  }
}

export function responseCache(req: Request, res: Response, next: NextFunction) {
  if (req.method !== "GET") return next();
  const match = CACHEABLE.exec(req.originalUrl);
  if (!match) return next();

  const repoId = match[1];
  // The user is part of the key: a cache hit skips the router's ownership check.
  const key = `${repoId}|${generation(repoId)}|${req.user?.id ?? "-"}|${req.originalUrl}`;
  const hit = entries.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    // Refresh recency: move to the end of the insertion order.
    entries.delete(key);
    entries.set(key, hit);
    res.set("X-Cache", "HIT");
    res.type("application/json").send(hit.body);
    return;
  }

  res.set("X-Cache", "MISS");
  const sendJson = res.json.bind(res);
  res.json = (body: unknown) => {
    if (res.statusCode === 200) store(key, JSON.stringify(body));
    return sendJson(body);
  };
  next();
}

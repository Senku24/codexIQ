"use client";

import { useState } from "react";
import { api, type SearchHit } from "@/lib/api";
import { cn } from "@/lib/cn";

const SOURCE_BADGE: Record<SearchHit["source"], string> = {
  vector: "badge-violet",
  path: "badge-mint",
  symbol: "badge-cyan",
  keyword: "badge-amber",
};

export function RepoSearch({
  repoId,
  onOpenFile,
}: {
  repoId: string;
  onOpenFile?: (path: string, line?: number) => void;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [mode, setMode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  async function runSearch(e?: React.FormEvent) {
    e?.preventDefault();
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const res = await api.search(repoId, q.trim());
      setHits(res.hits);
      setMode(
        res.mode === "hybrid"
          ? `hybrid · ${res.embeddingProvider}`
          : "keyword (path + symbols + content)"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
      setHits([]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 fade-up">
      <form onSubmit={runSearch} className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder='Try "JWT middleware", a filename, or a function name…'
          className="input-liquid flex-1 px-4 py-3.5 text-sm"
        />
        <button
          type="submit"
          disabled={loading || !q.trim()}
          className="btn-liquid px-6 py-3.5 text-sm"
        >
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      {mode && (
        <p className="text-xs text-muted">
          Mode: <span className="text-cyan-300">{mode}</span>
          {!mode.startsWith("hybrid") && (
            <span>
              {" "}
              · set{" "}
              <code className="text-violet-300">OPENAI_API_KEY</code> or{" "}
              <code className="text-violet-300">VOYAGE_API_KEY</code> + re-index
              for vectors
            </span>
          )}
        </p>
      )}

      {error && (
        <p className="text-sm text-rose-300" role="alert">
          {error}
        </p>
      )}

      {searched && !loading && hits.length === 0 && !error && (
        <p className="glass rounded-2xl border border-dashed border-white/10 px-4 py-10 text-center text-sm text-muted">
          No hits. Re-index if this repo predates M2 chunks.
        </p>
      )}

      <ul className="space-y-3">
        {hits.map((h, i) => (
          <li
            key={`${h.chunkId}-${h.path}-${h.startLine}`}
            className="glass glass-hover overflow-hidden rounded-2xl"
            style={{ animationDelay: `${i * 40}ms` }}
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-white/8 px-3 py-2.5">
              <span className={cn("badge", SOURCE_BADGE[h.source])}>
                {h.source}
              </span>
              <button
                type="button"
                onClick={() => onOpenFile?.(h.path, h.startLine)}
                className="font-mono text-xs text-primary transition hover:text-cyan-300"
              >
                {h.path}:{h.startLine}
                {h.endLine !== h.startLine ? `-${h.endLine}` : ""}
              </button>
              {h.symbolName && (
                <span className="font-mono text-xs text-muted">
                  {h.symbolKind} {h.symbolName}
                </span>
              )}
              <span className="ml-auto font-mono text-[10px] text-violet-300">
                {(h.score * 100).toFixed(0)}%
              </span>
            </div>
            <pre className="max-h-40 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-muted whitespace-pre-wrap">
              {h.content}
            </pre>
          </li>
        ))}
      </ul>
    </div>
  );
}

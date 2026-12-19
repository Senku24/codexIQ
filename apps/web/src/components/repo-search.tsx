"use client";

import { useState } from "react";
import { api, type SearchHit } from "@/lib/api";
import { Badge } from "./ui/badge";
import { Empty } from "./ui/empty";

export function RepoSearch({
  repoId,
  onOpenFile,
}: {
  repoId: string;
  onOpenFile: (path: string, line?: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [mode, setMode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.search(repoId, q, 25);
      setHits(res.hits);
      setMode(res.mode === "hybrid" ? `Semantic and keyword · ${res.embeddingProvider}` : "Keyword");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fade-in space-y-5">
      <form onSubmit={run} role="search" className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="code-search">Search the code</label>
        <input
          id="code-search"
          type="search"
          className="field"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for a symbol, phrase or concept"
        />
        <button type="submit" className="btn btn-primary shrink-0" disabled={busy || !query.trim()}>
          {busy ? "Searching…" : "Search"}
        </button>
      </form>

      {mode && <p className="text-xs text-muted">{mode}</p>}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      {hits && hits.length === 0 && <Empty title="No matches." />}

      {hits && hits.length > 0 && (
        <ul className="card divide-y divide-[var(--line)] overflow-hidden">
          {hits.map((h) => (
            <li key={h.chunkId}>
              <button
                type="button"
                onClick={() => onOpenFile(h.path, h.startLine)}
                className="block w-full space-y-1.5 px-4 py-3 text-left hover:bg-[var(--surface-2)]"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mono min-w-0 truncate text-xs text-ink-2">
                    {h.path}:{h.startLine}
                  </span>
                  {h.symbolName && <Badge>{h.symbolKind ? `${h.symbolKind} ` : ""}{h.symbolName}</Badge>}
                  <span className="ml-auto text-[11px] uppercase tracking-wide text-faint">{h.source}</span>
                </div>
                <pre className="mono line-clamp-3 overflow-hidden whitespace-pre-wrap text-xs text-muted">{h.content}</pre>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

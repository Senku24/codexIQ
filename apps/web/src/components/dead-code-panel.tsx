"use client";

import { useEffect, useState } from "react";
import { api, type DeadCodeResult } from "@/lib/api";
import { cn } from "@/lib/cn";

export function DeadCodePanel({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile?: (path: string, line?: number) => void;
}) {
  const [data, setData] = useState<DeadCodeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"files" | "symbols">("files");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    api
      .getDeadCode(repoId)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Analysis failed");
      });
    return () => {
      cancelled = true;
    };
  }, [repoId, ready]);

  if (!ready) {
    return <p className="text-sm text-muted">Dead-code analysis needs a ready index.</p>;
  }
  if (error) {
    return (
      <p className="text-sm text-rose-300" role="alert">
        {error}
      </p>
    );
  }
  if (!data) {
    return <p className="pulse-soft text-sm text-muted">Analyzing…</p>;
  }

  return (
    <div className="fade-up space-y-4">
      <div className="glass rounded-2xl px-4 py-3 text-xs text-muted leading-relaxed">
        Heuristic only: orphan <strong className="text-primary">files</strong> (zero
        inbound imports) and <strong className="text-primary">exports</strong>{" "}
        whose names are never referenced elsewhere. Entry-like paths are excluded.
        Confidence is not a guarantee of safety to delete.
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Orphan files", data.stats.orphanFileCount, "#f472b6"],
          ["Orphan symbols", data.stats.orphanSymbolCount, "#fbbf24"],
          ["Import edges", data.stats.edgeCount, "#22d3ee"],
          ["Files scanned", data.stats.fileCount, "#8b5cf6"],
        ].map(([label, val, color]) => (
          <div
            key={label as string}
            className="stat-card glass rounded-2xl px-3 py-3"
            style={{ ["--stat-color" as string]: color as string }}
          >
            <p className="text-[11px] text-muted">{label}</p>
            <p className="text-xl font-semibold">{val as number}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 border-b border-white/10">
        {(
          [
            ["files", `Files (${data.deadFiles.length})`],
            ["symbols", `Symbols (${data.deadSymbols.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            data-active={tab === id}
            className="tab-liquid px-3 py-2.5 text-sm"
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "files" && (
        <div className="glass max-h-[min(55vh,420px)] overflow-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-[#121224]/95 text-xs text-muted backdrop-blur">
              <tr>
                <th className="px-3 py-2">Path</th>
                <th className="px-3 py-2">Confidence</th>
                <th className="px-3 py-2">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.deadFiles.map((f) => (
                <tr key={f.fileId} className="hover:bg-white/[0.03]">
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="font-mono text-xs text-violet-300 hover:text-cyan-300"
                      onClick={() => onOpenFile?.(f.path)}
                    >
                      {f.path}
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={cn(
                        "badge",
                        f.confidence === "high"
                          ? "badge-pink"
                          : f.confidence === "medium"
                            ? "badge-amber"
                            : "badge-violet"
                      )}
                    >
                      {f.confidence}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted">{f.reason}</td>
                </tr>
              ))}
              {data.deadFiles.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-8 text-center text-muted">
                    No orphan files detected.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "symbols" && (
        <div className="glass max-h-[min(55vh,420px)] overflow-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-[#121224]/95 text-xs text-muted backdrop-blur">
              <tr>
                <th className="px-3 py-2">Symbol</th>
                <th className="px-3 py-2">Location</th>
                <th className="px-3 py-2">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.deadSymbols.map((s) => (
                <tr key={s.id} className="hover:bg-white/[0.03]">
                  <td className="px-3 py-2">
                    <span className="badge badge-cyan mr-2">{s.kind}</span>
                    <span className="font-mono text-xs">{s.name}</span>
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="font-mono text-xs text-muted hover:text-cyan-300"
                      onClick={() => onOpenFile?.(s.path, s.startLine)}
                    >
                      {s.path}:{s.startLine}
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    <span className="badge badge-amber">{s.confidence}</span>
                    <p className="mt-1 max-w-xs text-[11px] text-muted">
                      {s.reason}
                    </p>
                  </td>
                </tr>
              ))}
              {data.deadSymbols.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-8 text-center text-muted">
                    No unused-looking exports detected.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

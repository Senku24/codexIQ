"use client";

import { useEffect, useState } from "react";
import { api, type DeadCodeResult } from "@/lib/api";
import { Badge } from "./ui/badge";
import { Stat } from "./ui/stat";
import { Empty } from "./ui/empty";
import { PanelSkeleton } from "./ui/skeleton";

const TONE = { high: "bad", medium: "warn", low: "neutral" } as const;

export function DeadCodePanel({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile: (path: string, line?: number) => void;
}) {
  const [data, setData] = useState<DeadCodeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"files" | "symbols">("files");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    api
      .getDeadCode(repoId)
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : "Could not load dead-code results"));
    return () => {
      cancelled = true;
    };
  }, [repoId, ready]);

  if (!ready) return <Empty title="Dead-code candidates appear when indexing finishes." />;
  if (error) return <p role="alert" className="text-sm text-bad">{error}</p>;
  if (!data) return <PanelSkeleton rows={4} />;

  const items = tab === "files" ? data.deadFiles.length : data.deadSymbols.length;

  return (
    <div className="fade-in space-y-6">
      <p className="max-w-2xl text-sm text-muted">
        Candidates only. The check looks for files and exports that no resolved import reaches. Dynamic imports, framework conventions and public APIs can cause false positives. Review each one before deleting.
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orphan files" value={data.stats.orphanFileCount} hint={`of ${data.stats.fileCount} scanned`} />
        <Stat label="Unused exports" value={data.stats.orphanSymbolCount} hint={`of ${data.stats.exportSymbolCount} exported`} />
        <Stat label="Internal imports" value={data.stats.edgeCount} />
        <Stat label="Files scanned" value={data.stats.fileCount} />
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-1.5" role="tablist" aria-label="Candidate type">
          {(["files", "symbols"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              type="button"
              onClick={() => setTab(t)}
              className={tab === t ? "badge tone-accent" : "badge hover:text-ink"}
            >
              {t === "files" ? `Files (${data.deadFiles.length})` : `Exports (${data.deadSymbols.length})`}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted tabular-nums">{items} shown</span>
      </div>

      {items === 0 ? (
        <Empty title="No candidates found." />
      ) : (
        <ul className="card divide-y divide-[var(--line)] overflow-hidden">
          {tab === "files" &&
            data.deadFiles.slice(0, 200).map((f) => (
              <li key={f.fileId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button type="button" className="mono min-w-0 flex-1 truncate text-left text-xs text-ink-2 hover:text-ink" onClick={() => onOpenFile(f.path)}>
                  {f.path}
                </button>
                <span className="text-xs text-muted">{f.reason}</span>
                <Badge tone={TONE[f.confidence]}>{f.confidence}</Badge>
              </li>
            ))}
          {tab === "symbols" &&
            data.deadSymbols.slice(0, 200).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button type="button" className="min-w-0 flex-1 text-left text-sm hover:text-ink" onClick={() => onOpenFile(s.path, s.startLine)}>
                  <span className="font-medium">{s.name}</span>{" "}
                  <span className="mono text-xs text-muted">{s.path}:{s.startLine}</span>
                </button>
                <span className="text-xs text-muted">{s.reason}</span>
                <Badge tone={TONE[s.confidence]}>{s.confidence}</Badge>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { readReport, type Finding } from "@/lib/review";
import type { FileMeta } from "@/lib/api";
import { Badge } from "./ui/badge";
import { Empty } from "./ui/empty";

const LEVEL_TONE: Record<string, "bad" | "warn" | "accent" | "neutral"> = {
  error: "bad",
  warning: "warn",
  note: "accent",
};

export function Review({
  files,
  onOpenFile,
}: {
  files: FileMeta[];
  onOpenFile: (path: string, line?: number) => void;
}) {
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const known = useMemo(() => new Set(files.map((f) => f.path)), [files]);
  const large = useMemo(
    () => files.filter((f) => (f.symbolCount ?? 0) >= 10).sort((a, b) => (b.symbolCount ?? 0) - (a.symbolCount ?? 0)),
    [files],
  );
  const matched = findings?.filter((f) => known.has(f.path)).length ?? 0;

  async function onFile(file: File | undefined) {
    setError(null);
    setFindings(null);
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("This report is larger than 5 MB. Export a smaller report.");
      return;
    }
    try {
      setFindings(readReport(await file.text()));
      setFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read this file.");
    }
  }

  return (
    <div className="fade-in grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby="sarif-heading" className="card card-pad space-y-5">
        <div>
          <h2 id="sarif-heading" className="font-semibold">Import a SARIF report</h2>
          <p className="text-sm text-muted">
            Upload results from a linter or scanner. Findings are matched to files in this repository. Nothing is uploaded to the server.
          </p>
        </div>
        <label className="block">
          <span className="sr-only">SARIF file</span>
          <input
            type="file"
            accept=".sarif,.json,application/json"
            onChange={(e) => void onFile(e.target.files?.[0])}
            className="block w-full text-sm text-muted file:mr-4 file:h-9 file:cursor-pointer file:rounded-[var(--radius-sm)] file:border file:border-[var(--line-strong)] file:bg-[var(--surface-2)] file:px-3 file:text-sm file:text-ink hover:file:bg-[var(--surface-3)]"
          />
        </label>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}

        {findings && (
          <div className="space-y-3">
            <p className="text-sm text-muted tabular-nums">
              {findings.length} findings from {fileName} · {matched} matched to files here
            </p>
            {findings.length === 0 ? (
              <Empty title="The report contains no findings." />
            ) : (
              <ul className="max-h-[32rem] divide-y divide-[var(--line)] overflow-auto rounded-[var(--radius-sm)] border border-[var(--line)]">
                {findings.slice(0, 200).map((f, i) => (
                  <li key={i} className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge tone={LEVEL_TONE[f.level] ?? "neutral"}>{f.level}</Badge>
                      <span className="mono text-muted">{f.rule}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-ink-2">{f.message}</p>
                    {f.path && (
                      <button
                        type="button"
                        className="mono mt-1 text-xs text-muted hover:text-ink"
                        onClick={() => onOpenFile(f.path, f.line)}
                        disabled={!known.has(f.path)}
                      >
                        {f.path}:{f.line}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {findings.length > 200 && (
              <p className="text-xs text-faint">Showing the first 200 of {findings.length} findings.</p>
            )}
          </div>
        )}
      </section>

      <aside aria-labelledby="maint-heading" className="card card-pad space-y-3 self-start">
        <div>
          <h2 id="maint-heading" className="font-semibold">Large files</h2>
          <p className="text-sm text-muted">Files with 10 or more symbols. Good candidates for splitting or review.</p>
        </div>
        {large.length === 0 ? (
          <p className="text-sm text-muted">No file has 10 or more symbols.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {large.slice(0, 20).map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2">
                <button type="button" className="mono min-w-0 truncate text-left text-xs text-ink-2 hover:text-ink" onClick={() => onOpenFile(f.path)}>
                  {f.path}
                </button>
                <span className="shrink-0 text-xs tabular-nums text-muted">{f.symbolCount}</span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

"use client";
import { useState } from "react";
import { readReport, type Finding } from "@/lib/review";
import type { FileMeta } from "@/lib/api";

export function Review({
  files,
  open,
}: {
  files: FileMeta[];
  open: (path: string, line?: number) => void;
}) {
  const [items, setItems] = useState<Finding[]>();
  const [error, setError] = useState("");
  const paths = new Set(files.map((f) => f.path));
  const large = files
    .filter((f) => f.symbolCount && f.symbolCount >= 10)
    .sort((a, b) => b.symbolCount! - a.symbolCount!)
    .slice(0, 5);
  return (
    <section className="glass rounded-xl p-5 space-y-4 text-sm">
      <h2 className="font-semibold">Security reports</h2>
      <p>
        Open a SARIF 2.1.0 report from your scanner for the same revision. The
        report stays in this browser. Only paths matching indexed files can
        open. This view does not run a scan or verify the revision.
      </p>
      <input
        aria-label="Open SARIF"
        type="file"
        accept=".sarif,.json"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setItems(undefined);
          setError("");
          try {
            if (file.size > 5000000) throw Error("Choose a report under 5 MB.");
            setItems(readReport(await file.text()));
          } catch (err) {
            setError(err instanceof Error ? err.message : "Cannot read report");
          }
        }}
      />
      {error && <p role="alert">{error}</p>}
      {items && (
        <p>
          {items.length} results ·{" "}
          {items.filter((i) => !paths.has(i.path)).length} unmatched · showing
          up to 200
        </p>
      )}
      {items?.slice(0, 200).map((item, i) => (
        <article key={i} className="break-words border-t border-white/10 py-2">
          <strong>
            {item.level} · {item.rule}
          </strong>
          <p>{item.message}</p>
          <button
            className="text-cyan-300 disabled:text-slate-400"
            disabled={!paths.has(item.path)}
            onClick={() => open(item.path, item.line)}
          >
            {item.path || "No source location"} · L{item.line}
          </button>
        </article>
      ))}
      <h2 className="font-semibold">Maintenance review</h2>
      <p>
        Files with at least ten symbols are worth checking for unrelated
        responsibilities. Group related handlers and add tests before splitting
        a module.
      </p>
      {!large.length && <p>No files meet this threshold.</p>}
      {large.map((f) => (
        <button
          key={f.id}
          className="block break-all text-cyan-300"
          onClick={() => open(f.path)}
        >
          {f.path} · {f.symbolCount} symbols
        </button>
      ))}
    </section>
  );
}

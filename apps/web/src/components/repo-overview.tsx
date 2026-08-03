"use client";

import { useEffect, useState } from "react";
import { api, type Overview, type GraphData, type RouteInfo } from "@/lib/api";

function StatCard({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string | number;
  sub?: string;
  color: string;
}) {
  return (
    <div
      className="stat-card glass glass-hover rounded-2xl px-4 py-3.5"
      style={{ ["--stat-color" as string]: color }}
    >
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-primary">
        {value}
      </p>
      {sub && (
        <p className="mt-0.5 truncate text-[11px] text-muted" title={sub}>
          {sub}
        </p>
      )}
    </div>
  );
}

const KIND_ORDER = [
  "function",
  "class",
  "interface",
  "type",
  "component",
  "route",
  "export",
];

export function RepoOverview({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile?: (path: string, line?: number) => void;
}) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"symbols" | "deps" | "apis">("symbols");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      try {
        const [o, g, r] = await Promise.all([
          api.getOverview(repoId),
          api.getGraph(repoId),
          api.getRoutes(repoId),
        ]);
        if (cancelled) return;
        setOverview(o.overview);
        setGraph(g.graph);
        setRoutes(r.routes);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load overview");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [repoId, ready]);

  if (!ready) {
    return (
      <p className="text-sm text-muted">Overview unlocks when indexing finishes.</p>
    );
  }

  if (error) {
    return (
      <p className="text-sm text-rose-300" role="alert">
        {error}
      </p>
    );
  }

  if (!overview) {
    return (
      <p className="pulse-soft text-sm text-muted">Loading overview…</p>
    );
  }

  const kinds = KIND_ORDER.filter((k) => overview.symbolsByKind[k]).concat(
    Object.keys(overview.symbolsByKind).filter((k) => !KIND_ORDER.includes(k))
  );

  return (
    <div className="space-y-6 fade-up">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          label="Files"
          value={overview.fileCount.toLocaleString()}
          color="#8b5cf6"
        />
        <StatCard
          label="Symbols"
          value={overview.symbolCount.toLocaleString()}
          sub={kinds
            .slice(0, 3)
            .map((k) => `${overview.symbolsByKind[k]} ${k}`)
            .join(" · ")}
          color="#22d3ee"
        />
        <StatCard
          label="Import edges"
          value={overview.edgeCount.toLocaleString()}
          sub="dependency graph"
          color="#f472b6"
        />
        <StatCard
          label="API routes"
          value={overview.routeCount.toLocaleString()}
          sub="Express-style"
          color="#34d399"
        />
        <StatCard
          label="Chunks"
          value={(overview.chunkCount ?? 0).toLocaleString()}
          sub={
            overview.embeddingsReady
              ? `vectors · ${overview.embeddingProvider}`
              : "keyword search ready"
          }
          color="#a78bfa"
        />
      </div>

      {Object.keys(overview.languages).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(overview.languages)
            .sort((a, b) => b[1] - a[1])
            .map(([lang, n]) => (
              <span
                key={lang}
                className="glass rounded-full px-3 py-1 text-xs text-muted"
              >
                {lang}{" "}
                <span className="font-medium text-cyan-300">{n}</span>
              </span>
            ))}
        </div>
      )}

      <div className="flex gap-1 border-b border-white/10">
        {(
          [
            ["symbols", "Symbols"],
            ["deps", "Dependencies"],
            ["apis", "API routes"],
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

      {tab === "symbols" && (
        <div className="glass max-h-72 overflow-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-[#121224]/95 text-xs text-muted backdrop-blur">
              <tr>
                <th className="px-3 py-2.5 font-medium">Kind</th>
                <th className="px-3 py-2.5 font-medium">Name</th>
                <th className="px-3 py-2.5 font-medium">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {overview.sampleSymbols.map((s) => (
                <tr key={s.id} className="transition hover:bg-white/[0.03]">
                  <td className="px-3 py-2">
                    <span className="badge badge-violet">{s.kind}</span>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-primary/90">
                    {s.name}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="font-mono text-xs text-muted transition hover:text-cyan-300"
                      onClick={() => onOpenFile?.(s.path, s.startLine)}
                    >
                      {s.path}:{s.startLine}
                    </button>
                  </td>
                </tr>
              ))}
              {overview.sampleSymbols.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-8 text-center text-muted">
                    No symbols extracted.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "deps" && (
        <div className="glass max-h-72 space-y-1.5 overflow-auto rounded-2xl p-4 font-mono text-xs">
          {!graph || graph.edges.length === 0 ? (
            <p className="text-sm text-muted">
              No internal import edges (only relative imports are linked).
            </p>
          ) : (
            graph.edges.slice(0, 80).map((e) => (
              <div key={e.id} className="text-muted">
                <button
                  type="button"
                  className="text-violet-300 hover:text-violet-200"
                  onClick={() => onOpenFile?.(e.from)}
                >
                  {e.from}
                </button>
                <span className="mx-2 bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">
                  →
                </span>
                <button
                  type="button"
                  className="text-cyan-300 hover:text-cyan-200"
                  onClick={() => onOpenFile?.(e.to)}
                >
                  {e.to}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "apis" && (
        <div className="glass max-h-72 overflow-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-[#121224]/95 text-xs text-muted backdrop-blur">
              <tr>
                <th className="px-3 py-2.5 font-medium">Method</th>
                <th className="px-3 py-2.5 font-medium">Path</th>
                <th className="px-3 py-2.5 font-medium">File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {routes.map((r) => (
                <tr key={r.id} className="hover:bg-white/[0.03]">
                  <td className="px-3 py-2">
                    <span className="badge badge-mint">{r.method}</span>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{r.path}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="font-mono text-xs text-muted hover:text-cyan-300"
                      onClick={() => onOpenFile?.(r.filePath, r.line)}
                    >
                      {r.filePath}:{r.line}
                    </button>
                  </td>
                </tr>
              ))}
              {routes.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-8 text-center text-muted">
                    No Express-style routes detected.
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

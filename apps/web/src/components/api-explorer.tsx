"use client";

import { useEffect, useMemo, useState } from "react";
import { api, type RouteInfo } from "@/lib/api";
import { cn } from "@/lib/cn";

const METHOD_BADGE: Record<string, string> = {
  GET: "badge-mint",
  POST: "badge-cyan",
  PUT: "badge-amber",
  PATCH: "badge-violet",
  DELETE: "badge-pink",
  USE: "badge-violet",
  ALL: "badge-amber",
};

export function ApiExplorer({
  repoId,
  ready,
  onOpenFile,
}: {
  repoId: string;
  ready: boolean;
  onOpenFile?: (path: string, line?: number) => void;
}) {
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<string>("all");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    api
      .getRoutes(repoId)
      .then((r) => {
        if (!cancelled) setRoutes(r.routes);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load routes");
      });
    return () => {
      cancelled = true;
    };
  }, [repoId, ready]);

  const methods = useMemo(() => {
    const s = new Set(routes.map((r) => r.method));
    return ["all", ...Array.from(s).sort()];
  }, [routes]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return routes.filter((r) => {
      if (method !== "all" && r.method !== method) return false;
      if (!qq) return true;
      return (
        r.path.toLowerCase().includes(qq) ||
        r.filePath.toLowerCase().includes(qq) ||
        r.middleware.some((m) => m.toLowerCase().includes(qq))
      );
    });
  }, [routes, method, q]);

  if (!ready) {
    return <p className="text-sm text-muted">API explorer unlocks when ready.</p>;
  }

  if (error) {
    return (
      <p className="text-sm text-rose-300" role="alert">
        {error}
      </p>
    );
  }

  return (
    <div className="fade-up space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter path, file, middleware…"
          className="input-liquid flex-1 px-4 py-2.5 text-sm"
        />
        <div className="flex flex-wrap gap-1.5">
          {methods.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethod(m)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition",
                method === m
                  ? "bg-gradient-to-r from-violet-600 to-cyan-600 text-white shadow-[0_4px_16px_rgba(139,92,246,0.35)]"
                  : "glass text-muted hover:text-primary"
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-muted">
        <span className="text-cyan-300">{filtered.length}</span> of {routes.length}{" "}
        Express-style routes
      </p>

      <div className="glass max-h-[min(65vh,520px)] overflow-auto rounded-2xl">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-[#121224]/95 text-xs text-muted backdrop-blur">
            <tr>
              <th className="px-3 py-2.5 font-medium">Method</th>
              <th className="px-3 py-2.5 font-medium">Path</th>
              <th className="px-3 py-2.5 font-medium">Middleware</th>
              <th className="px-3 py-2.5 font-medium">Location</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {filtered.map((r) => (
              <tr key={r.id} className="transition hover:bg-white/[0.03]">
                <td className="px-3 py-2">
                  <span
                    className={cn(
                      "badge",
                      METHOD_BADGE[r.method] ?? "badge-violet"
                    )}
                  >
                    {r.method}
                  </span>
                </td>
                <td className="px-3 py-2 font-mono text-xs text-primary/90">
                  {r.path}
                </td>
                <td className="px-3 py-2 text-xs text-muted">
                  {r.middleware.length ? r.middleware.join(", ") : "—"}
                </td>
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
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-10 text-center text-muted">
                  No routes match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

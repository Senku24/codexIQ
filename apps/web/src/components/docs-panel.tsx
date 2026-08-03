"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export function DocsPanel({
  repoId,
  ready,
}: {
  repoId: string;
  ready: boolean;
}) {
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [polished, setPolished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usePolish, setUsePolish] = useState(false);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.generateDocs(repoId, usePolish);
      setMarkdown(res.markdown);
      setPolished(res.polished);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setLoading(false);
    }
  }

  function download() {
    if (!markdown) return;
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "CODEXIQ-README.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copy() {
    if (!markdown) return;
    await navigator.clipboard.writeText(markdown);
  }

  if (!ready) {
    return <p className="text-sm text-muted">Docs unlock when indexing finishes.</p>;
  }

  return (
    <div className="fade-up space-y-4">
      <div className="glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-primary">Documentation generator</p>
          <p className="mt-1 text-xs text-muted">
            Builds a README from files, symbols, import edges, and routes.
            Optional Claude polish if <code className="text-violet-300">ANTHROPIC_API_KEY</code>{" "}
            is set.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={usePolish}
              onChange={(e) => setUsePolish(e.target.checked)}
              className="rounded border-white/20"
            />
            Claude polish
          </label>
          <button
            type="button"
            onClick={() => void generate()}
            disabled={loading}
            className="btn-liquid px-4 py-2 text-sm"
          >
            {loading ? "Generating…" : "Generate"}
          </button>
          {markdown && (
            <>
              <button
                type="button"
                onClick={() => void copy()}
                className="glass glass-hover rounded-xl px-3 py-2 text-xs"
              >
                Copy
              </button>
              <button
                type="button"
                onClick={download}
                className="glass glass-hover rounded-xl px-3 py-2 text-xs"
              >
                Download .md
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <p className="text-sm text-rose-300" role="alert">
          {error}
        </p>
      )}

      {markdown && (
        <div className="glass-strong overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
            <span className="text-xs text-muted">
              Preview {polished ? "· polished by Claude" : "· structural draft"}
            </span>
          </div>
          <pre className="max-h-[min(65vh,520px)] overflow-auto p-4 font-mono text-[11px] leading-relaxed text-muted whitespace-pre-wrap">
            {markdown}
          </pre>
        </div>
      )}

      {!markdown && !loading && (
        <div className="glass rounded-2xl border border-dashed border-white/10 px-4 py-12 text-center text-sm text-muted">
          Generate living docs from your index — no hand-written README required.
        </div>
      )}
    </div>
  );
}

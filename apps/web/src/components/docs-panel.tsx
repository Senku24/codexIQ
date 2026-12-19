"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Empty } from "./ui/empty";

export function DocsPanel({ repoId, ready }: { repoId: string; ready: boolean }) {
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [polish, setPolish] = useState(false);
  const [polished, setPolished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready) return <Empty title="The README draft is available when indexing finishes." />;

  async function generate() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const res = await api.generateDocs(repoId, polish);
      setMarkdown(res.markdown);
      setPolished(res.polished);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the draft");
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!markdown) return;
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "CODEXIQ-README.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copy() {
    if (!markdown) return;
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
  }

  return (
    <div className="fade-in space-y-5">
      <div className="card card-pad flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm text-muted">
            Built from the file tree, languages, entry points and exported symbols. Check every claim before you publish it.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={polish} onChange={(e) => setPolish(e.target.checked)} className="h-4 w-4 accent-[var(--accent-solid)]" />
            AI polish
          </label>
          <button type="button" className="btn btn-primary" onClick={generate} disabled={busy}>
            {busy ? "Generating…" : markdown ? "Regenerate" : "Generate draft"}
          </button>
        </div>
      </div>

      {polish && <p className="text-xs text-faint">AI polish sends the draft text to the configured chat provider.</p>}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      {markdown && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span>{polished ? "Polished by AI" : "Generated without AI"}</span>
            <span className="ml-auto flex gap-2">
              <button type="button" className="btn btn-ghost h-8 text-xs" onClick={copy}>
                {copied ? "Copied" : "Copy"}
              </button>
              <button type="button" className="btn btn-ghost h-8 text-xs" onClick={download}>
                Download .md
              </button>
            </span>
          </div>
          <pre className="card max-h-[60vh] overflow-auto whitespace-pre-wrap p-5 font-mono text-xs leading-relaxed text-ink-2">{markdown}</pre>
        </div>
      )}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api } from "@/lib/api";

const EXAMPLES = ["expressjs/express", "honojs/hono", "colinhacks/zod"];

/** Hero import field: one pill with the URL input and its button, plus one-click example repositories. */
export function ImportForm() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const value = url.trim();
    if (!value) return;
    setBusy(true);
    try {
      const { repo } = await api.importRepo(value);
      router.push(`/repos/${repo.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <label htmlFor="repo-url" className="sr-only">
        Public GitHub repository URL
      </label>
      <div className="hero-field">
        <input
          ref={input}
          id="repo-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://github.com/owner/repo"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "repo-url-error" : "repo-url-hint"}
          disabled={busy}
        />
        <button type="submit" className="btn btn-primary h-11 shrink-0 rounded-full px-6" disabled={busy || !url.trim()}>
          {busy ? "Starting…" : "Map this repo"}
        </button>
      </div>

      {error ? (
        <p id="repo-url-error" role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : (
        <div id="repo-url-hint" className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>Try one:</span>
          {EXAMPLES.map((name) => (
            <button
              key={name}
              type="button"
              className="chip mono"
              disabled={busy}
              onClick={() => {
                setUrl(`https://github.com/${name}`);
                input.current?.focus();
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

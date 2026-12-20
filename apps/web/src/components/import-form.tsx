"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, ApiError, type Me } from "@/lib/api";
import { clockTime } from "@/lib/format";

const EXAMPLES = ["expressjs/express", "honojs/hono", "colinhacks/zod"];

/** Hero import field: one pill with the URL input and its button, plus one-click example repositories. */
export function ImportForm({ quota, retentionHours }: { quota?: Me["imports"] | null; retentionHours?: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitedUntil, setLimitedUntil] = useState<string | null>(null);
  const exhausted = Boolean(quota && quota.used >= quota.limit && quota.resetAt);
  const resetAt = limitedUntil ?? (exhausted ? (quota?.resetAt ?? null) : null);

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
      if (err instanceof ApiError && err.data.code === "import_quota") {
        setLimitedUntil(typeof err.data.retryAt === "string" ? err.data.retryAt : null);
      }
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
          disabled={busy || Boolean(resetAt)}
        />
        <button type="submit" className="btn btn-primary h-11 shrink-0 rounded-full px-6" disabled={busy || !url.trim() || Boolean(resetAt)}>
          {busy ? "Starting…" : "Map this repo"}
        </button>
      </div>

      {resetAt ? (
        <p id="repo-url-error" role="alert" className="text-sm text-warn">
          You have used today&apos;s import. You can import again at {clockTime(resetAt)}.
        </p>
      ) : error ? (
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
      {retentionHours ? (
        <p className="text-xs text-faint">
          Imported code is stored for {retentionHours} hours, then deleted automatically. You can delete it any time.
          {quota ? ` Imports today: ${Math.min(quota.used, quota.limit)} of ${quota.limit}.` : ""}
        </p>
      ) : null}
    </form>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { TrashIcon } from "./icons";

/** Two-step delete: the first click asks, the second removes the repository and all its data. */
export function DeleteRepoButton({ repoId, disabled, compact }: { repoId: string; disabled?: boolean; compact?: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.deleteRepo(repoId);
      if (compact) router.refresh();
      else {
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <span className="flex items-center gap-2">
      {error && (
        <span role="alert" className="text-xs text-bad">
          {error}
        </span>
      )}
      {confirming ? (
        <>
          <button type="button" className="btn btn-ghost rounded-full" onClick={() => setConfirming(false)} disabled={busy}>
            Keep it
          </button>
          <button
            type="button"
            className="btn btn-ghost rounded-full border-[rgba(240,112,127,0.45)] text-bad"
            onClick={remove}
            disabled={busy}
          >
            {busy ? "Deleting…" : compact ? "Delete" : "Delete this repository"}
          </button>
        </>
      ) : compact ? (
        <button
          type="button"
          aria-label="Delete repository"
          title="Delete repository"
          className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-[var(--surface-3)] hover:text-bad disabled:opacity-40"
          onClick={() => setConfirming(true)}
          disabled={disabled}
        >
          <TrashIcon />
        </button>
      ) : (
        <button type="button" className="btn btn-ghost rounded-full" onClick={() => setConfirming(true)} disabled={disabled}>
          <TrashIcon className="text-muted" />
          Delete
        </button>
      )}
    </span>
  );
}

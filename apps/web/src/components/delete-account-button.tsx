"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { api } from "@/lib/api";

/** Two-step "delete everything I imported". The import limit is not reset by this. */
export function DeleteAccountButton() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.deleteMe();
      await signOut({ redirectTo: "/" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
      setBusy(false);
      setConfirming(false);
      router.refresh();
    }
  }

  if (!confirming) {
    return (
      <button type="button" className="btn btn-ghost w-full rounded-full text-bad" onClick={() => setConfirming(true)}>
        Delete all my data
      </button>
    );
  }
  return (
    <div className="space-y-2 text-sm">
      <p>Deletes every repository you imported, your chats and your account. Your daily import limit stays.</p>
      {error && (
        <p role="alert" className="text-bad">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost rounded-full" onClick={() => setConfirming(false)} disabled={busy}>
          Keep it
        </button>
        <button type="button" className="btn btn-ghost rounded-full text-bad" onClick={remove} disabled={busy}>
          {busy ? "Deleting…" : "Delete everything"}
        </button>
      </div>
    </div>
  );
}

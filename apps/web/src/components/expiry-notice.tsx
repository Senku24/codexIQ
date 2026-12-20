"use client";

import { useEffect, useState } from "react";
import { timeLeftLabel } from "@/lib/format";

/** Tells the owner when this repository will be deleted automatically. Updates every 30 s. */
export function ExpiryNotice({ expiresAt }: { expiresAt: string | null | undefined }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!expiresAt) return null;
  return (
    <p className="card card-pad text-sm text-ink-2" role="note">
      This repository and its chats are deleted automatically{" "}
      <strong className="text-ink">{now === null ? "soon" : `in ${timeLeftLabel(expiresAt, now)}`}</strong>. You can delete it
      earlier with the Delete button.
    </p>
  );
}

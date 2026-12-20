import { prisma } from "./prisma.js";
import { invalidateRepoCache } from "./response-cache.js";

const HOUR_MS = 3_600_000;
/** A repo still pending or indexing after this long is stuck (the API restarted or the job died). */
const STUCK_AFTER_MS = 2 * HOUR_MS;

/** When a repository finished now should be deleted. Null keeps it until the owner deletes it. */
export function expiryFrom(finishedAt: Date, retentionHours: number): Date | null {
  return retentionHours > 0 ? new Date(finishedAt.getTime() + retentionHours * HOUR_MS) : null;
}

/** Whole hours and minutes left, for messages ("17 h 40 m"). Null when there is no expiry. */
export function timeLeft(expiresAt: Date | null, now = new Date()): { hours: number; minutes: number } | null {
  if (!expiresAt) return null;
  const ms = Math.max(0, expiresAt.getTime() - now.getTime());
  return { hours: Math.floor(ms / HOUR_MS), minutes: Math.floor((ms % HOUR_MS) / 60_000) };
}

/**
 * Deletes, with everything stored for them (files, symbols, edges, routes, chunks, chats, messages):
 * - repositories past their `expiresAt`,
 * - repositories with no owner (created before accounts existed; nobody can open them),
 * - repositories stuck pending or indexing for over two hours.
 * Returns how many were removed.
 */
export async function purgeExpiredRepos(now = new Date()): Promise<number> {
  const stuckBefore = new Date(now.getTime() - STUCK_AFTER_MS);
  const doomed = await prisma.repo.findMany({
    where: {
      OR: [
        { expiresAt: { lt: now } },
        { ownerId: null },
        { status: { in: ["pending", "indexing"] }, updatedAt: { lt: stuckBefore } },
      ],
    },
    select: { id: true },
  });
  let removed = 0;
  for (const r of doomed) {
    try {
      await prisma.repo.delete({ where: { id: r.id } });
      removed += 1;
    } catch {
      // Already gone, or deleted by its owner a moment ago.
    }
    invalidateRepoCache(r.id);
  }
  return removed;
}

/** Runs the purge now and every 10 minutes. The timer does not keep the process alive. */
export function startPurgeTimer(): void {
  const run = () =>
    purgeExpiredRepos()
      .then((n) => n > 0 && console.log(`[purge] removed ${n} repository(ies)`))
      .catch((err) => console.warn("[purge] failed:", err instanceof Error ? err.message : err));
  void run();
  setInterval(run, 10 * 60_000).unref();
}

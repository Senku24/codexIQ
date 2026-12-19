import { prisma } from "./prisma.js";
import { invalidateRepoCache } from "./response-cache.js";

/**
 * Deletes finished (ready or failed) repositories not updated within `ttlHours`.
 * Rows cascade to files, symbols, edges, routes, chunks and chats. Returns how many were removed.
 */
export async function purgeExpiredRepos(ttlHours: number, now = new Date()): Promise<number> {
  if (ttlHours <= 0) return 0;
  const cutoff = new Date(now.getTime() - ttlHours * 3_600_000);
  const old = await prisma.repo.findMany({
    where: { status: { in: ["ready", "failed"] }, updatedAt: { lt: cutoff } },
    select: { id: true },
  });
  for (const r of old) {
    await prisma.repo.delete({ where: { id: r.id } }).catch(() => undefined);
    invalidateRepoCache(r.id);
  }
  return old.length;
}

/** Runs the purge now and every 10 minutes. The timer does not keep the process alive. */
export function startPurgeTimer(ttlHours: number): void {
  if (ttlHours <= 0) return;
  const run = () =>
    purgeExpiredRepos(ttlHours)
      .then((n) => n > 0 && console.log(`[purge] removed ${n} repository(ies) older than ${ttlHours} h`))
      .catch((err) => console.warn("[purge] failed:", err instanceof Error ? err.message : err));
  void run();
  setInterval(run, 10 * 60_000).unref();
}

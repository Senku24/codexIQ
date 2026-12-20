import { createHash } from "node:crypto";
import { prisma } from "./prisma.js";

const DAY_MS = 24 * 3_600_000;

/** Stable, non-reversible key for a GitHub id. Quota rows carry this, never the id or login. */
export function subjectOf(githubId: string): string {
  return createHash("sha256").update(`codexiq:${githubId}`).digest("hex");
}

export type ImportQuota = { allowed: boolean; used: number; limit: number; resetAt: Date | null };

/**
 * Rolling-window rule. `counted` are the creation times of the user's started or succeeded imports.
 * Failed imports are not passed in, so a broken import never uses the quota.
 * `resetAt` is when the next import becomes possible (null when one is possible now).
 */
export function evaluateImportQuota(counted: Date[], limit: number, now: Date): ImportQuota {
  const since = now.getTime() - DAY_MS;
  const inWindow = counted.map((d) => d.getTime()).filter((t) => t > since).sort((a, b) => a - b);
  const used = inWindow.length;
  if (used < limit) return { allowed: true, used, limit, resetAt: null };
  // The import that must age out first is the one that brings the count back under the limit.
  const blocking = inWindow[used - limit];
  return { allowed: false, used, limit, resetAt: new Date(blocking + DAY_MS) };
}

export async function importQuota(subject: string, limit: number, now = new Date()): Promise<ImportQuota> {
  const rows = await prisma.importEvent.findMany({
    where: { subject, outcome: { in: ["started", "succeeded"] }, createdAt: { gt: new Date(now.getTime() - DAY_MS) } },
    select: { createdAt: true },
  });
  return evaluateImportQuota(rows.map((r) => r.createdAt), limit, now);
}

/**
 * Checks the quota and records a `started` import in one transaction. The advisory lock makes two
 * simultaneous requests from one user serialise, so they cannot both pass.
 */
export async function reserveImport(
  subject: string,
  limit: number,
  now = new Date(),
): Promise<{ ok: true; eventId: string } | { ok: false; quota: ImportQuota }> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${subject}))`;
    const rows = await tx.importEvent.findMany({
      where: { subject, outcome: { in: ["started", "succeeded"] }, createdAt: { gt: new Date(now.getTime() - DAY_MS) } },
      select: { createdAt: true },
    });
    const quota = evaluateImportQuota(rows.map((r) => r.createdAt), limit, now);
    if (!quota.allowed) return { ok: false as const, quota };
    const event = await tx.importEvent.create({ data: { subject, outcome: "started", createdAt: now } });
    return { ok: true as const, eventId: event.id };
  });
}

export async function finishImport(eventId: string, outcome: "succeeded" | "failed"): Promise<void> {
  await prisma.importEvent.update({ where: { id: eventId }, data: { outcome } }).catch(() => undefined);
}

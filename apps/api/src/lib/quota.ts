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

export type AiCaps = { enabled: boolean; perUser: number; globalCap: number };
export type AiDecision =
  | { allowed: true }
  | { allowed: false; reason: "disabled" | "user" | "global"; message: string };

/** Pure rule for AI calls: the master switch, then the user's daily share, then the global ceiling. */
export function evaluateAiCaps(i: AiCaps & { userCalls: number; globalCalls: number }): AiDecision {
  if (!i.enabled) return { allowed: false, reason: "disabled", message: "AI answers are switched off on this server." };
  if (i.userCalls >= i.perUser) {
    return { allowed: false, reason: "user", message: `You have used your ${i.perUser} AI answers for today. They reset at 00:00 UTC.` };
  }
  if (i.globalCalls >= i.globalCap) {
    return { allowed: false, reason: "global", message: "The demo has used up its AI budget for today. It resets at 00:00 UTC." };
  }
  return { allowed: true };
}

/** Start of the current UTC day, the unit AI usage is counted in. */
export function utcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Counts one AI call if the caps allow it. Checked and recorded under one lock, so the global cap
 * cannot be overshot by simultaneous requests. A reserved call that later fails still counts.
 */
export async function reserveAiCall(subject: string, caps: AiCaps, now = new Date()): Promise<AiDecision> {
  const day = utcDay(now);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('codexiq-ai-global'))`;
    const total = await tx.usageDay.aggregate({ where: { day }, _sum: { calls: true } });
    const mine = await tx.usageDay.findUnique({ where: { subject_day: { subject, day } }, select: { calls: true } });
    const decision = evaluateAiCaps({ ...caps, userCalls: mine?.calls ?? 0, globalCalls: total._sum.calls ?? 0 });
    if (!decision.allowed) return decision;
    await tx.usageDay.upsert({
      where: { subject_day: { subject, day } },
      create: { subject, day, calls: 1 },
      update: { calls: { increment: 1 } },
    });
    return decision;
  });
}

export async function aiCallsToday(subject: string, now = new Date()): Promise<number> {
  const row = await prisma.usageDay.findUnique({ where: { subject_day: { subject, day: utcDay(now) } }, select: { calls: true } });
  return row?.calls ?? 0;
}

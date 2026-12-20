import { Router, type RequestHandler } from "express";
import { prisma } from "../lib/prisma.js";
import { getConfig } from "../lib/config.js";
import { aiCallsToday, importQuota } from "../lib/quota.js";
import { forgetUser } from "../lib/identity.js";
import { invalidateRepoCache } from "../lib/response-cache.js";

export const meRouter = Router();

const wrap = (fn: (...a: Parameters<RequestHandler>) => Promise<void>): RequestHandler => (req, res, next) => {
  fn(req, res, next).catch(next);
};

// GET /me: who is signed in, what they may do today, and how long their data is kept.
meRouter.get(
  "/",
  wrap(async (req, res) => {
    const user = req.user!;
    const config = getConfig();
    const quota = await importQuota(user.subject, config.IMPORTS_PER_DAY);
    const aiUsed = await aiCallsToday(user.subject);
    res.json({
      user: { login: user.login },
      limits: { importsPerDay: config.IMPORTS_PER_DAY, retentionHours: config.RETENTION_HOURS },
      ai: { enabled: config.AI_ENABLED, used: aiUsed, limit: config.AI_CHATS_PER_USER_PER_DAY },
      imports: { used: quota.used, limit: quota.limit, resetAt: quota.resetAt?.toISOString() ?? null },
    });
  }),
);

// DELETE /me: delete every repository and the account. The import quota ledger stays (it holds no
// repository data and is keyed by a hash), so deleting an account does not reset the daily limit.
meRouter.delete(
  "/",
  wrap(async (req, res) => {
    const user = req.user!;
    const repos = await prisma.repo.findMany({ where: { ownerId: user.id }, select: { id: true, status: true } });
    if (repos.some((r) => r.status === "pending" || r.status === "indexing")) {
      res.status(409).json({ error: "An import is still running. Delete your data when it finishes." });
      return;
    }
    await prisma.user.delete({ where: { id: user.id } });
    for (const r of repos) invalidateRepoCache(r.id);
    forgetUser(user.githubId);
    res.json({ ok: true });
  }),
);

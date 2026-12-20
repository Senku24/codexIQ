import type { NextFunction, Request, Response } from "express";
import { prisma } from "./prisma.js";
import { subjectOf } from "./quota.js";
import { OPEN_PATHS } from "./auth.js";

export const USER_ID_HEADER = "x-codexiq-user-id";
export const USER_LOGIN_HEADER = "x-codexiq-user-login";

export type AuthUser = { id: string; githubId: string; login: string; subject: string };

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

const GITHUB_ID = /^[0-9]{1,20}$/;
const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
/** Used only when no shared secret is set (local development and the single-password preview). */
const LOCAL_USER = { githubId: "0", login: "local" };

const CACHE_TTL_MS = 5 * 60_000;
const cache = new Map<string, { user: AuthUser; at: number }>();

export function forgetUser(githubId: string): void {
  cache.delete(githubId);
}

function header(req: Request, name: string): string | undefined {
  const v = req.headers[name];
  return (Array.isArray(v) ? v[0] : v)?.trim();
}

export function parseBlockedLogins(value: string): Set<string> {
  return new Set(
    value
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

async function resolveUser(githubId: string, login: string): Promise<AuthUser> {
  const hit = cache.get(githubId);
  if (hit && hit.user.login === login && Date.now() - hit.at < CACHE_TTL_MS) return hit.user;
  const row = await prisma.user.upsert({
    where: { githubId },
    create: { githubId, login },
    update: { login, lastSeenAt: new Date() },
    select: { id: true },
  });
  const user: AuthUser = { id: row.id, githubId, login, subject: subjectOf(githubId) };
  cache.set(githubId, { user, at: Date.now() });
  return user;
}

/**
 * Who is calling. The web app proves the GitHub sign-in and forwards the identity in headers; the API
 * believes them only because the shared-secret gate (which runs first) accepted the request.
 * With no secret configured there is one local user, so development needs no sign-in.
 */
export function requireUser(opts: { secret: string | undefined; blockedLogins: Set<string> }) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (OPEN_PATHS.has(req.path) || req.path.startsWith("/internal/")) {
        next();
        return;
      }
      let githubId: string;
      let login: string;
      if (!opts.secret) {
        ({ githubId, login } = LOCAL_USER);
      } else {
        githubId = header(req, USER_ID_HEADER) ?? "";
        login = header(req, USER_LOGIN_HEADER) ?? "";
        if (!GITHUB_ID.test(githubId) || !GITHUB_LOGIN.test(login)) {
          res.status(401).json({ error: "Sign in required" });
          return;
        }
      }
      if (opts.blockedLogins.has(login.toLowerCase())) {
        res.status(403).json({ error: "This account is blocked" });
        return;
      }
      req.user = await resolveUser(githubId, login);
      next();
    } catch (err) {
      next(err);
    }
  };
}

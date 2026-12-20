import { createHash, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export const TOKEN_HEADER = "x-codexiq-token";

/** Paths reachable without the token: liveness and readiness probes only. */
export const OPEN_PATHS = new Set(["/health", "/readyz"]);

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Constant-time comparison. Hashing first makes both buffers the same length. */
export function tokenMatches(supplied: string | undefined, expected: string): boolean {
  if (!supplied) return false;
  return timingSafeEqual(digest(supplied), digest(expected));
}

/**
 * Shared-secret gate for deployments where the API is reachable from the internet
 * (Render behind the Vercel proxy). Every route except the probes needs the header.
 * With no secret configured the gate is off (local dev and the Caddy preview).
 */
export function requireApiToken(secret: string | undefined) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!secret || OPEN_PATHS.has(req.path)) {
      next();
      return;
    }
    const header = req.headers[TOKEN_HEADER];
    const supplied = Array.isArray(header) ? header[0] : header;
    if (!tokenMatches(supplied, secret)) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    next();
  };
}

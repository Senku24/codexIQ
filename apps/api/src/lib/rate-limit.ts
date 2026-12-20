import type { NextFunction, Request, Response } from "express";

type Bucket = { count: number; resetAt: number };

/**
 * Fixed-window counter per key (the signed-in user, else the client IP). Memory only, so it resets on restart and is per instance.
 * Good enough for one API instance; use a shared store before running several.
 */
export function createRateLimiter(opts: {
  limit: number;
  windowMs: number;
  now?: () => number;
  maxKeys?: number;
}) {
  const now = opts.now ?? Date.now;
  const maxKeys = opts.maxKeys ?? 10_000;
  const buckets = new Map<string, Bucket>();

  function prune(at: number) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= at) buckets.delete(key);
    }
  }

  return {
    check(key: string): { allowed: boolean; remaining: number; retryAfterSec: number } {
      const at = now();
      if (buckets.size >= maxKeys) prune(at);
      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= at) {
        bucket = { count: 0, resetAt: at + opts.windowMs };
        buckets.set(key, bucket);
      }
      bucket.count += 1;
      const allowed = bucket.count <= opts.limit;
      return {
        allowed,
        remaining: Math.max(0, opts.limit - bucket.count),
        retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - at) / 1000)),
      };
    },
  };
}

export function rateLimit(opts: { limit: number; windowMs: number; now?: () => number }) {
  const limiter = createRateLimiter(opts);
  return (req: Request, res: Response, next: NextFunction) => {
    const result = limiter.check(req.user?.id ?? req.ip ?? "unknown");
    res.set("RateLimit-Limit", String(opts.limit));
    res.set("RateLimit-Remaining", String(result.remaining));
    if (!result.allowed) {
      res.set("Retry-After", String(result.retryAfterSec));
      res.status(429).json({ error: "Too many requests. Wait a minute and try again." });
      return;
    }
    next();
  };
}

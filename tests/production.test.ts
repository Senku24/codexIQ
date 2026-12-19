import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../apps/api/src/lib/config.ts";
import { createRateLimiter } from "../apps/api/src/lib/rate-limit.ts";

test("config: defaults apply when optional variables are empty strings", () => {
  const cfg = loadConfig({ DATABASE_URL: "postgresql://x", PORT: "", WEB_ORIGIN: "" });
  assert.equal(cfg.PORT, 4000);
  assert.equal(cfg.WEB_ORIGIN, "http://localhost:3000");
  assert.equal(cfg.TRUST_PROXY, 1);
});

test("config: rejects a missing database and a non-URL origin, without echoing values", () => {
  assert.throws(() => loadConfig({}), /DATABASE_URL is required/);
  try {
    loadConfig({ DATABASE_URL: "postgresql://secret-value@host/db", WEB_ORIGIN: "not-a-url" });
    assert.fail("expected an error");
  } catch (err) {
    const message = String((err as Error).message);
    assert.match(message, /WEB_ORIGIN must be an absolute URL/);
    assert.doesNotMatch(message, /secret-value/);
  }
});

test("rate limiter: allows up to the limit per window, then blocks until the window resets", () => {
  let now = 0;
  const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: () => now });
  assert.equal(limiter.check("ip").allowed, true);
  assert.equal(limiter.check("ip").allowed, true);
  const third = limiter.check("ip");
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSec >= 1);
  assert.equal(limiter.check("other").allowed, true, "keys are independent");
  now = 1000;
  assert.equal(limiter.check("ip").allowed, true, "window reset");
});

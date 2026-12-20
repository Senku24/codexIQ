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

test("auth: token gate is off without a secret, closed with one, probes stay open", async () => {
  const { requireApiToken, tokenMatches } = await import("../apps/api/src/lib/auth.ts");
  assert.equal(tokenMatches("abc", "abc"), true);
  assert.equal(tokenMatches("abd", "abc"), false);
  assert.equal(tokenMatches(undefined, "abc"), false);

  function run(secret: string | undefined, path: string, token?: string) {
    let status = 200;
    let passed = false;
    const req = { path, headers: token ? { "x-codexiq-token": token } : {} } as never;
    const res = {
      status(code: number) {
        status = code;
        return this;
      },
      json() {
        return this;
      },
    } as never;
    requireApiToken(secret)(req, res, () => {
      passed = true;
    });
    return { status, passed };
  }

  const secret = "0123456789abcdef-secret";
  assert.equal(run(undefined, "/repos").passed, true, "no secret configured");
  assert.deepEqual(run(secret, "/repos"), { status: 401, passed: false });
  assert.deepEqual(run(secret, "/repos", "wrong-token-value-here"), { status: 401, passed: false });
  assert.equal(run(secret, "/repos", secret).passed, true);
  assert.equal(run(secret, "/health").passed, true);
  assert.equal(run(secret, "/readyz").passed, true);
});

test("config: shared secret must be at least 16 characters", () => {
  assert.throws(
    () => loadConfig({ DATABASE_URL: "postgresql://x", API_SHARED_SECRET: "short" }),
    /API_SHARED_SECRET must be at least 16 characters/,
  );
  const cfg = loadConfig({ DATABASE_URL: "postgresql://x", API_SHARED_SECRET: "0123456789abcdef" });
  assert.equal(cfg.API_SHARED_SECRET, "0123456789abcdef");
});

test("config: shared secret is trimmed (a pasted trailing newline must not break the gate)", () => {
  const cfg = loadConfig({ DATABASE_URL: "postgresql://x", API_SHARED_SECRET: "0123456789abcdef\n" });
  assert.equal(cfg.API_SHARED_SECRET, "0123456789abcdef");
});

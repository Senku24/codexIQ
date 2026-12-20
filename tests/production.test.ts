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

import { evaluateImportQuota, subjectOf } from "../apps/api/src/lib/quota.ts";
import { expiryFrom, timeLeft } from "../apps/api/src/lib/purge.ts";
import { parseBlockedLogins } from "../apps/api/src/lib/identity.ts";

const H = 3_600_000;

test("quota: one import per rolling 24 hours, and the reset time is exact", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const free = evaluateImportQuota([], 1, now);
  assert.equal(free.allowed, true);
  assert.equal(free.resetAt, null);

  const tenHoursAgo = new Date(now.getTime() - 10 * H);
  const blocked = evaluateImportQuota([tenHoursAgo], 1, now);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.used, 1);
  assert.equal(blocked.resetAt?.toISOString(), new Date(tenHoursAgo.getTime() + 24 * H).toISOString());

  // The window rolls: an import 25 hours ago no longer counts.
  assert.equal(evaluateImportQuota([new Date(now.getTime() - 25 * H)], 1, now).allowed, true);
});

test("quota: with a limit of 2 the oldest import in the window sets the reset time", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const a = new Date(now.getTime() - 20 * H);
  const b = new Date(now.getTime() - 5 * H);
  const q = evaluateImportQuota([b, a], 2, now);
  assert.equal(q.allowed, false);
  assert.equal(q.resetAt?.toISOString(), new Date(a.getTime() + 24 * H).toISOString());
  assert.equal(evaluateImportQuota([b], 2, now).allowed, true);
});

test("quota: the subject key is stable and does not contain the GitHub id", () => {
  assert.equal(subjectOf("12345"), subjectOf("12345"));
  assert.notEqual(subjectOf("12345"), subjectOf("12346"));
  assert.doesNotMatch(subjectOf("12345"), /12345/);
});

test("retention: expiry is set from the finish time and 0 hours keeps data", () => {
  const t = new Date("2026-12-21T00:00:00Z");
  assert.equal(expiryFrom(t, 24)?.toISOString(), "2026-12-22T00:00:00.000Z");
  assert.equal(expiryFrom(t, 0), null);
  assert.deepEqual(timeLeft(new Date("2026-12-21T17:40:30Z"), t), { hours: 17, minutes: 40 });
  assert.deepEqual(timeLeft(new Date("2026-12-20T00:00:00Z"), t), { hours: 0, minutes: 0 });
  assert.equal(timeLeft(null), null);
});

test("config: v3 defaults (24 h retention, one import per day) and blocked logins parse", () => {
  const cfg = loadConfig({ DATABASE_URL: "postgresql://x" });
  assert.equal(cfg.RETENTION_HOURS, 24);
  assert.equal(cfg.IMPORTS_PER_DAY, 1);
  assert.deepEqual([...parseBlockedLogins(" Evil, spam-bot ,,")], ["evil", "spam-bot"]);
});

import { evaluateAiCaps, utcDay } from "../apps/api/src/lib/quota.ts";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

test("ai caps: switch, per-user share and global ceiling apply in that order", () => {
  const base = { enabled: true, perUser: 15, globalCap: 200, userCalls: 0, globalCalls: 0 };
  assert.equal(evaluateAiCaps(base).allowed, true);
  assert.deepEqual(evaluateAiCaps({ ...base, enabled: false }), {
    allowed: false,
    reason: "disabled",
    message: "AI answers are switched off on this server.",
  });
  const user = evaluateAiCaps({ ...base, userCalls: 15 });
  assert.equal(user.allowed, false);
  assert.equal(!user.allowed && user.reason, "user");
  assert.equal(evaluateAiCaps({ ...base, userCalls: 14 }).allowed, true);
  const global = evaluateAiCaps({ ...base, globalCalls: 200 });
  assert.equal(!global.allowed && global.reason, "global");
  // With a share of 0 nobody gets AI, whatever the global count is.
  assert.equal(evaluateAiCaps({ ...base, perUser: 0 }).allowed, false);
});

test("ai caps: usage is counted per UTC day", () => {
  assert.equal(utcDay(new Date("2026-12-21T23:59:59Z")).toISOString(), "2026-12-21T00:00:00.000Z");
  assert.equal(utcDay(new Date("2026-12-22T00:00:01Z")).toISOString(), "2026-12-22T00:00:00.000Z");
});

test("secrets: the web app never reads an AI provider key", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name)) files.push(p);
    }
  };
  walk(new URL("../apps/web/src", import.meta.url).pathname);
  assert.ok(files.length > 10);
  for (const f of files) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /OPENAI_|ANTHROPIC_|VOYAGE_/, `${f} must not touch AI provider keys`);
  }
});

import { authConfigured, isPublicPath, safeCallback } from "../apps/web/src/lib/auth-env.ts";

test("web gate: only the landing page, login, privacy, SEO files, auth and cron are public", () => {
  for (const p of ["/", "/login", "/privacy", "/robots.txt", "/sitemap.xml", "/api/auth/callback/github", "/api/cron/purge"]) {
    assert.equal(isPublicPath(p), true, p);
  }
  for (const p of ["/repos/abc", "/api/repos", "/api/me", "/api/internal/purge", "/api/authx", "/loginx", "/api"]) {
    assert.equal(isPublicPath(p), false, p);
  }
});

test("web gate: sign-in needs all three variables, and callbacks stay on the site", () => {
  assert.equal(authConfigured({}), false);
  assert.equal(authConfigured({ AUTH_SECRET: "a", AUTH_GITHUB_ID: "b" }), false);
  assert.equal(authConfigured({ AUTH_SECRET: "a", AUTH_GITHUB_ID: "b", AUTH_GITHUB_SECRET: " " }), false);
  assert.equal(authConfigured({ AUTH_SECRET: "a", AUTH_GITHUB_ID: "b", AUTH_GITHUB_SECRET: "c" }), true);
  assert.equal(safeCallback("/repos/1?x=2"), "/repos/1?x=2");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", undefined]) {
    assert.equal(safeCallback(bad), "/", String(bad));
  }
});

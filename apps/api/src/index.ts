import "dotenv/config";
import express from "express";
import cors from "cors";
import { startPurgeTimer } from "./lib/purge.js";
import { prisma } from "./lib/prisma.js";
import { loadConfig } from "./lib/config.js";
import { rateLimit } from "./lib/rate-limit.js";
import { requireApiToken } from "./lib/auth.js";
import { parseBlockedLogins, requireUser } from "./lib/identity.js";
import { reposRouter } from "./routes/repos.js";
import { meRouter } from "./routes/me.js";
import { internalRouter } from "./routes/internal.js";
import { activeIndexJobs } from "./indexer/pipeline.js";
import { responseCache } from "./lib/response-cache.js";
import { getEmbeddingProvider } from "./lib/embeddings.js";
import { getLlmProvider } from "./lib/llm.js";

const config = loadConfig();
const origin = config.WEB_ORIGIN;

const app = express();
app.disable("x-powered-by");
// Caddy sits in front of the API in the preview. Trust only that many proxy hops.
app.set("trust proxy", config.TRUST_PROXY);

app.use(cors({ origin }));
app.use((req, res, next) => {
  const started = Date.now();
  // Capture the path now: routers rewrite req.path while a request is being handled.
  const path = req.originalUrl.split("?")[0];
  res.on("finish", () => {
    // Path only: query strings can contain search text, and bodies are never logged.
    console.log(
      JSON.stringify({
        t: new Date().toISOString(),
        method: req.method,
        path,
        status: res.statusCode,
        ms: Date.now() - started,
      }),
    );
  });
  next();
});
// Probes (/health, /readyz) stay open. Everything else needs the shared secret when one is set.
app.use(requireApiToken(config.API_SHARED_SECRET));
// Then identify the caller from the headers the web app forwards (one local user when no secret is set).
app.use(requireUser({ secret: config.API_SHARED_SECRET, blockedLogins: parseBlockedLogins(config.BLOCKED_GITHUB_LOGINS) }));
if (!config.API_SHARED_SECRET) {
  console.warn("API_SHARED_SECRET is not set: every request is treated as one local user. Set it in production.");
}
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.headers.origin && req.headers.origin !== origin) {
    res.sendStatus(403);
    return;
  }
  if (req.method === "POST" && !req.is("application/json")) {
    res.sendStatus(415);
    return;
  }
  next();
});
// Null bytes cannot be stored in Postgres text columns. Reject them before any handler runs.
app.use((req, res, next) => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(req.originalUrl);
  } catch {
    res.status(400).json({ error: "Bad request" });
    return;
  }
  if (decoded.includes("\0")) {
    res.status(400).json({ error: "Invalid characters in request" });
    return;
  }
  next();
});
app.use(express.json({ limit: "1mb" }));

// Expensive writes: import (clones a repo), chat (LLM call), generate-docs (LLM when polishing).
const expensive = rateLimit({ limit: config.RATE_LIMIT_PER_MINUTE, windowMs: 60_000 });
app.use("/repos", (req, res, next) => (req.method === "POST" ? expensive(req, res, next) : next()));

// Read endpoints that do heavy work per call: full-text search, dead-code scan, user-flow scan.
// Separate, higher budget, because the workspace warms these on every ready repo.
const heavyRead = rateLimit({ limit: 60, windowMs: 60_000 });
const HEAVY_READ = /^\/[^/]+\/(search|deadcode|flows)$/;
app.use("/repos", (req, res, next) =>
  req.method === "GET" && HEAVY_READ.test(req.path) ? heavyRead(req, res, next) : next(),
);

// Liveness: the process is up.
app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "codexiq-api",
    embeddings: getEmbeddingProvider(),
    chat: getLlmProvider() === "none" ? "offline" : getLlmProvider(),
  });
});

// Readiness: the database answers. Compose and load balancers should use this.
app.get("/readyz", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, database: "up" });
  } catch {
    res.status(503).json({ ok: false, database: "down" });
  }
});

app.use(responseCache);
app.use("/repos", reposRouter);
app.use("/me", meRouter);
app.use("/internal", internalRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const e = err as { status?: number; statusCode?: number; expose?: boolean; message?: string };
    const status = e.status ?? e.statusCode;
    if (status && status >= 400 && status < 500) {
      // Body-parser and similar errors are safe to describe.
      res.status(status).json({ error: e.expose && e.message ? e.message : "Bad request" });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  },
);

// The preview has exactly one API instance. Interrupted jobs cannot resume.
const interrupted = "Indexing interrupted. Import the repository again.";
await prisma.$transaction([
  prisma.job.updateMany({
    where: { phase: { notIn: ["done", "failed"] } },
    data: { phase: "failed", error: interrupted },
  }),
  prisma.repo.updateMany({
    where: { status: { in: ["pending", "indexing"] } },
    data: { status: "failed", error: interrupted },
  }),
  // An import that never finished must not use up the daily quota.
  prisma.importEvent.updateMany({ where: { outcome: "started" }, data: { outcome: "failed" } }),
]);

const server = app.listen(config.PORT, config.API_HOST, () => {
  console.log(`CodexIQ API listening on ${config.API_HOST}:${config.PORT}`);
  startPurgeTimer();
});

let stopping = false;
function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received. Closing.`);
  const force = setTimeout(() => process.exit(1), config.SHUTDOWN_TIMEOUT_MS);
  force.unref();
  server.close(async () => {
    // Let running imports finish within the timeout. Unfinished ones are marked failed on next start.
    const deadline = Date.now() + config.SHUTDOWN_TIMEOUT_MS;
    while (activeIndexJobs() > 0 && Date.now() < deadline) {
      console.log(`Waiting for ${activeIndexJobs()} import(s) to finish.`);
      await new Promise((r) => setTimeout(r, 2000));
    }
    await prisma.$disconnect().catch(() => undefined);
    process.exit(activeIndexJobs() > 0 ? 1 : 0);
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

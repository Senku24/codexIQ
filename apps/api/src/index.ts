import "dotenv/config";
import express from "express";
import { prisma } from "./lib/prisma.js";
import cors from "cors";
import { reposRouter } from "./routes/repos.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4000);

const origin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
app.disable("x-powered-by");
app.use(cors({ origin }));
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
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "codexiq-api",
    milestone: "M5",
    embeddings: process.env.VOYAGE_API_KEY
      ? "voyage"
      : process.env.OPENAI_API_KEY
        ? "openai"
        : "none",
    chat: process.env.ANTHROPIC_API_KEY ? "claude" : "offline",
  });
});

app.use("/repos", reposRouter);

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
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
]);
app.listen(PORT, process.env.API_HOST ?? "127.0.0.1", () => {
  console.log(`CodexIQ API listening on http://localhost:${PORT}`);
});

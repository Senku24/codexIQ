import "dotenv/config";
import express from "express";
import cors from "cors";
import { reposRouter } from "./routes/repos.js";

const app = express();
const PORT = Number(process.env.PORT ?? 4000);

app.use(cors({ origin: true }));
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
    _next: express.NextFunction
  ) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
);

app.listen(PORT, () => {
  console.log(`CodexIQ API listening on http://localhost:${PORT}`);
});

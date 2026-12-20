import {
  Router,
  type RequestHandler,
  type Request,
  type Response,
} from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { parseGithubUrl } from "../lib/github.js";
import { runIndexJob } from "../indexer/pipeline.js";
import { invalidateRepoCache } from "../lib/response-cache.js";
import { hybridSearch } from "../search/hybrid.js";
import { extractLinks, extractPages } from "../analysis/flows.js";
import {
  embeddingsConfigured,
  getEmbeddingProvider,
} from "../lib/embeddings.js";
import {
  chatConfigured,
  getChatMessages,
  listChats,
  runChat,
} from "../chat/rag.js";
import { getConfig } from "../lib/config.js";
import { finishImport, reserveAiCall, reserveImport, type AiDecision } from "../lib/quota.js";
import { analyzeDeadCode } from "../analysis/deadcode.js";
import { generateRepoDocs } from "../analysis/docs.js";

export const reposRouter = Router();

// Express 4 does not forward rejected promises to error middleware.
function route(
  handler: (
    req: Request<Record<string, string>>,
    res: Response,
  ) => Promise<void>,
): RequestHandler<Record<string, string>> {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}
const activeImports = new Set<string>();

/** Repo row without the internal owner id. */
function publicRepo<T extends { ownerId?: string | null }>(repo: T): Omit<T, "ownerId"> {
  const { ownerId: _owner, ...rest } = repo;
  return rest;
}

/** Counts one paid AI call for this user, or says why not. No call is counted when no AI key is set. */
async function aiDecision(req: Request, wanted: boolean): Promise<AiDecision> {
  if (!wanted || !chatConfigured()) return { allowed: true };
  const config = getConfig();
  return reserveAiCall(req.user!.subject, {
    enabled: config.AI_ENABLED,
    perUser: config.AI_CHATS_PER_USER_PER_DAY,
    globalCap: config.AI_DAILY_CALL_CAP,
  });
}

// Every route with :id first proves the repo belongs to the caller. A repo that exists but belongs
// to someone else answers 404, exactly like a missing one, so ids cannot be probed.
reposRouter.param("id", (req, res, next, id) => {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: "Sign in required" });
    return;
  }
  prisma.repo
    .findFirst({ where: { id, ownerId: user.id }, select: { id: true } })
    .then((owned) => {
      if (!owned) {
        res.status(404).json({ error: "Repo not found" });
        return;
      }
      next();
    })
    .catch(next);
});
const importSchema = z.object({
  url: z.string().min(3),
});

// POST /repos — import by public GitHub URL, kick off indexing
reposRouter.post(
  "/",
  route(async (req, res) => {
    try {
      const body = importSchema.parse(req.body);
      const parsed = parseGithubUrl(body.url);

      const user = req.user!;
      const config = getConfig();
      const key = `${user.id}|${parsed.githubUrl.toLowerCase()}`;
      if (activeImports.has(key) || activeImports.size >= 2) {
        res
          .status(429)
          .json({ error: "Import in progress. Try again shortly." });
        return;
      }
      activeImports.add(key);
      let started = false;
      let eventId: string | undefined;
      try {
        // One import per user per rolling day. Failed imports do not count.
        const reserved = await reserveImport(user.subject, config.IMPORTS_PER_DAY);
        if (!reserved.ok) {
          const retryAt = reserved.quota.resetAt;
          if (retryAt) res.set("Retry-After", String(Math.max(1, Math.ceil((retryAt.getTime() - Date.now()) / 1000))));
          res.status(429).json({
            error: "Daily import limit reached. You can import again later.",
            code: "import_quota",
            limit: reserved.quota.limit,
            retryAt: retryAt?.toISOString() ?? null,
          });
          return;
        }
        eventId = reserved.eventId;

        const existing = await prisma.repo.findFirst({
          where: { ownerId: user.id, githubUrl: parsed.githubUrl },
          orderBy: { createdAt: "desc" },
        });

        const repo =
          existing ??
          (await prisma.repo.create({
            data: {
              githubUrl: parsed.githubUrl,
              name: parsed.name,
              status: "pending",
              ownerId: user.id,
            },
          }));

        if (existing) {
          await prisma.repo.update({
            where: { id: existing.id },
            data: {
              status: "pending",
              error: null,
              fileCount: 0,
              indexedAt: null,
              commitSha: null,
              expiresAt: null,
            },
          });
        }

        const job = await prisma.job.create({
          data: {
            repoId: repo.id,
            phase: "cloning",
            progress: 0,
          },
        });

        const importEventId = eventId;
        void runIndexJob(repo.id, job.id, parsed.cloneUrl)
          .catch(console.error)
          .then(async () => {
            const done = await prisma.repo.findUnique({ where: { id: repo.id }, select: { status: true } });
            await finishImport(importEventId, done?.status === "ready" ? "succeeded" : "failed");
          })
          .catch(console.error)
          .finally(() => activeImports.delete(key));
        started = true;

        const fresh = await prisma.repo.findUniqueOrThrow({
          where: { id: repo.id },
        });
        res.status(201).json({ repo: publicRepo(fresh), job });
      } finally {
        if (!started) {
          activeImports.delete(key);
          // The import never began, so it must not use the quota.
          if (eventId) await finishImport(eventId, "failed");
        }
      }
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.flatten() });
        return;
      }
      console.error(err);
      const message = "Import failed";
      res.status(400).json({ error: message });
    }
  }),
);

// GET /repos
reposRouter.get(
  "/",
  route(async (req, res) => {
    const repos = await prisma.repo.findMany({
      where: { ownerId: req.user!.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        githubUrl: true,
        name: true,
        defaultBranch: true,
        status: true,
        fileCount: true,
        indexedAt: true,
        error: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    res.json({ repos });
  }),
);

// DELETE /repos/:id — remove a repository and everything derived from it (cascades)
reposRouter.delete(
  "/:id",
  route(async (req, res) => {
    const repo = await prisma.repo.findUnique({ where: { id: req.params.id }, select: { id: true, status: true } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }
    if (repo.status === "pending" || repo.status === "indexing") {
      res.status(409).json({ error: "Indexing is still running. Delete it when it finishes." });
      return;
    }
    await prisma.repo.delete({ where: { id: repo.id } });
    invalidateRepoCache(repo.id);
    res.json({ ok: true });
  }),
);

// GET /repos/:id
reposRouter.get(
  "/:id",
  route(async (req, res) => {
    const repo = await prisma.repo.findUnique({ where: { id: req.params.id } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }
    res.json({ repo: publicRepo(repo) });
  }),
);

// GET /repos/:id/overview — aggregate stats for dashboard
reposRouter.get(
  "/:id/overview",
  route(async (req, res) => {
    const repoId = req.params.id;
    const repo = await prisma.repo.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }

    const [
      symbolGroups,
      edgeCount,
      routeCount,
      langGroups,
      topSymbols,
      chunkCount,
    ] = await Promise.all([
      prisma.symbol.groupBy({
        by: ["kind"],
        where: { file: { repoId } },
        _count: { _all: true },
      }),
      prisma.edge.count({ where: { repoId } }),
      prisma.route.count({ where: { repoId } }),
      prisma.file.groupBy({
        by: ["language"],
        where: { repoId },
        _count: { _all: true },
      }),
      prisma.symbol.findMany({
        where: { file: { repoId }, kind: { not: "export" } },
        take: 40,
        orderBy: [{ kind: "asc" }, { name: "asc" }],
        select: {
          id: true,
          kind: true,
          name: true,
          startLine: true,
          endLine: true,
          signature: true,
          file: { select: { path: true } },
        },
      }),
      prisma.chunk.count({ where: { file: { repoId } } }),
    ]);

    const symbolsByKind: Record<string, number> = {};
    let symbolCount = 0;
    for (const g of symbolGroups) {
      symbolsByKind[g.kind] = g._count._all;
      symbolCount += g._count._all;
    }

    const languages: Record<string, number> = {};
    for (const g of langGroups) {
      languages[g.language ?? "unknown"] = g._count._all;
    }

    res.json({
      overview: {
        repo,
        fileCount: repo.fileCount,
        symbolCount,
        symbolsByKind,
        edgeCount,
        routeCount,
        chunkCount,
        embeddingsReady: embeddingsConfigured(),
        embeddingProvider: getEmbeddingProvider(),
        languages,
        sampleSymbols: topSymbols.map((s) => ({
          id: s.id,
          kind: s.kind,
          name: s.name,
          startLine: s.startLine,
          endLine: s.endLine,
          signature: s.signature,
          path: s.file.path,
        })),
      },
    });
  }),
);

// GET /repos/:id/job — polled for progress
reposRouter.get(
  "/:id/job",
  route(async (req, res) => {
    const job = await prisma.job.findFirst({
      where: { repoId: req.params.id },
      orderBy: { createdAt: "desc" },
    });
    if (!job) {
      res.status(404).json({ error: "No job found" });
      return;
    }
    res.json({ job });
  }),
);

// GET /repos/:id/files — file tree listing
// GET /repos/:id/files?path=src/index.ts — single file with content
reposRouter.get(
  "/:id/files",
  route(async (req, res) => {
    const repoId = req.params.id;
    const repo = await prisma.repo.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }

    const filePath =
      typeof req.query.path === "string" ? req.query.path : undefined;

    if (filePath) {
      const file = await prisma.file.findUnique({
        where: {
          repoId_path: { repoId, path: filePath },
        },
        select: {
          id: true,
          path: true,
          language: true,
          size: true,
          content: true,
          contentHash: true,
          symbols: {
            select: {
              id: true,
              kind: true,
              name: true,
              startLine: true,
              endLine: true,
              signature: true,
            },
            orderBy: { startLine: "asc" },
          },
        },
      });
      if (!file) {
        res.status(404).json({ error: "File not found" });
        return;
      }
      res.json({ file });
      return;
    }

    const files = await prisma.file.findMany({
      where: { repoId },
      select: {
        id: true,
        path: true,
        language: true,
        size: true,
        _count: { select: { symbols: true } },
      },
      orderBy: { path: "asc" },
    });
    res.json({
      files: files.map((f) => ({
        id: f.id,
        path: f.path,
        language: f.language,
        size: f.size,
        symbolCount: f._count.symbols,
      })),
    });
  }),
);

// GET /repos/:id/symbols
reposRouter.get(
  "/:id/symbols",
  route(async (req, res) => {
    const repoId = req.params.id;
    const kind =
      typeof req.query.kind === "string" ? req.query.kind : undefined;
    const q = typeof req.query.q === "string" ? req.query.q : undefined;
    const take = Math.min(Number(req.query.limit) || 100, 500);
    const SYMBOL_KINDS = ["function", "class", "interface", "component", "route", "type", "export"];
    if (kind !== undefined && !SYMBOL_KINDS.includes(kind)) {
      res.status(400).json({ error: `Unknown symbol kind. Use one of: ${SYMBOL_KINDS.join(", ")}` });
      return;
    }

    const repo = await prisma.repo.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }

    const symbols = await prisma.symbol.findMany({
      where: {
        file: { repoId },
        ...(kind
          ? {
              kind: kind as
                | "function"
                | "class"
                | "interface"
                | "component"
                | "route"
                | "type"
                | "export",
            }
          : {}),
        ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}),
      },
      take,
      orderBy: { name: "asc" },
      select: {
        id: true,
        kind: true,
        name: true,
        startLine: true,
        endLine: true,
        signature: true,
        file: { select: { path: true } },
      },
    });

    res.json({
      symbols: symbols.map((s) => ({
        id: s.id,
        kind: s.kind,
        name: s.name,
        startLine: s.startLine,
        endLine: s.endLine,
        signature: s.signature,
        path: s.file.path,
      })),
    });
  }),
);

// GET /repos/:id/graph — dependency graph for React Flow
reposRouter.get(
  "/:id/graph",
  route(async (req, res) => {
    const repoId = req.params.id;
    const includeIsolated =
      req.query.isolated === "1" || req.query.isolated === "true";
    const repo = await prisma.repo.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }

    const [edges, files] = await Promise.all([
      prisma.edge.findMany({
        where: { repoId },
        select: {
          id: true,
          kind: true,
          fromFile: { select: { id: true, path: true, language: true } },
          toFile: { select: { id: true, path: true, language: true } },
        },
      }),
      includeIsolated
        ? prisma.file.findMany({
            where: {
              repoId,
            },
            select: {
              id: true,
              path: true,
              language: true,
              symbols: {
                where: { kind: "component" },
                select: { name: true, startLine: true },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const inDegree = new Map<string, number>();
    const outDegree = new Map<string, number>();
    const nodeMap = new Map<
      string,
      {
        id: string;
        path: string;
        language?: string | null;
        symbols?: { name: string; startLine: number }[];
      }
    >();

    for (const e of edges) {
      nodeMap.set(e.fromFile.id, e.fromFile);
      nodeMap.set(e.toFile.id, e.toFile);
      inDegree.set(e.toFile.id, (inDegree.get(e.toFile.id) ?? 0) + 1);
      outDegree.set(e.fromFile.id, (outDegree.get(e.fromFile.id) ?? 0) + 1);
    }

    if (includeIsolated) {
      for (const f of files) {
        nodeMap.set(f.id, f);
      }
    }

    res.json({
      graph: {
        nodes: Array.from(nodeMap.values()).map((n) => ({
          id: n.id,
          path: n.path,
          components: n.symbols,
          label: n.path.split("/").pop() ?? n.path,
          language: n.language ?? null,
          inDegree: inDegree.get(n.id) ?? 0,
          outDegree: outDegree.get(n.id) ?? 0,
        })),
        edges: edges.map((e) => ({
          id: e.id,
          kind: e.kind,
          from: e.fromFile.path,
          to: e.toFile.path,
          fromFileId: e.fromFile.id,
          toFileId: e.toFile.id,
        })),
      },
    });
  }),
);

// GET /repos/:id/routes — Express-style API discovery
reposRouter.get(
  "/:id/routes",
  route(async (req, res) => {
    const repoId = req.params.id;
    const repo = await prisma.repo.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }

    const routes = await prisma.route.findMany({
      where: { repoId },
      orderBy: [{ method: "asc" }, { path: "asc" }],
      select: {
        id: true,
        method: true,
        path: true,
        line: true,
        middleware: true,
        file: { select: { path: true } },
      },
    });

    res.json({
      routes: routes.map((r) => ({
        id: r.id,
        method: r.method,
        path: r.path,
        line: r.line,
        middleware: r.middleware,
        filePath: r.file.path,
      })),
    });
  }),
);

// GET /repos/:id/search?q= — hybrid keyword + vector
reposRouter.get(
  "/:id/search",
  route(async (req, res) => {
    const repoId = req.params.id;
    const q = typeof req.query.q === "string" ? req.query.q : "";
    const limit = Math.max(
      1,
      Math.min(50, Math.trunc(Number(req.query.limit) || 20)),
    );

    const repo = await prisma.repo.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }
    if (!q.trim() || q.length > 8000) {
      res.status(400).json({ error: "Enter a query of up to 8000 characters" });
      return;
    }

    try {
      const result = await hybridSearch(repoId, q, { limit });
      res.json({
        query: q.trim(),
        mode: result.mode,
        embeddingProvider: result.embeddingProvider,
        hits: result.hits,
      });
    } catch (err) {
      console.error(err);
      const message = "Search failed";
      res.status(500).json({ error: message });
    }
  }),
);

// GET /repos/:id/deadcode
reposRouter.get(
  "/:id/flows",
  route(async (req, res) => {
    const repoId = req.params.id;
    // Repo check and path list are independent, so they run together.
    const [repo, paths] = await Promise.all([
      prisma.repo.findUnique({ where: { id: repoId }, select: { id: true } }),
      prisma.file.findMany({ where: { repoId }, select: { path: true } }),
    ]);
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }
    // Content is loaded only for pages and layouts, which is where links live.
    const pages = extractPages(paths.map((f) => f.path));
    const pageFiles = new Set(pages.map((p) => p.filePath));
    const linkSources = paths.filter(
      (f) => pageFiles.has(f.path) || /(?:^|\/)layout\.(?:tsx|jsx)$/.test(f.path),
    );
    const contents = linkSources.length
      ? await prisma.file.findMany({
          where: { repoId, path: { in: linkSources.map((f) => f.path) } },
          select: { path: true, content: true },
        })
      : [];
    const sources = contents
      .filter((f) => f.content)
      .map((f) => ({ filePath: f.path, content: f.content as string }));
    const links = extractLinks(sources, pages);
    res.json({ pages, links });
  }),
);

reposRouter.get(
  "/:id/deadcode",
  route(async (req, res) => {
    const repoId = req.params.id;
    const repo = await prisma.repo.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }
    try {
      const result = await analyzeDeadCode(repoId);
      res.json(result);
    } catch (err) {
      console.error(err);
      const message = "Dead code analysis failed";
      res.status(500).json({ error: message });
    }
  }),
);

// POST /repos/:id/generate-docs  { polish?: boolean }
reposRouter.post(
  "/:id/generate-docs",
  route(async (req, res) => {
    try {
      const repoId = req.params.id;
      const schema = z.object({
        polish: z.boolean().optional(),
      });
      const body = schema.parse(req.body ?? {});
      const repo = await prisma.repo.findUnique({ where: { id: repoId } });
      if (!repo) {
        res.status(404).json({ error: "Repo not found" });
        return;
      }
      if (repo.status !== "ready") {
        res.status(409).json({ error: "Repository is not ready yet" });
        return;
      }
      const ai = await aiDecision(req, body.polish === true);
      const docs = await generateRepoDocs(repoId, { polish: body.polish, aiAllowed: ai.allowed });
      res.json(docs);
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.flatten() });
        return;
      }
      console.error(err);
      const message = "Doc generation failed";
      res.status(500).json({ error: message });
    }
  }),
);

// GET /repos/:id/chats
reposRouter.get(
  "/:id/chats",
  route(async (req, res) => {
    const repoId = req.params.id;
    const repo = await prisma.repo.findUnique({ where: { id: repoId } });
    if (!repo) {
      res.status(404).json({ error: "Repo not found" });
      return;
    }
    const chats = await listChats(repoId);
    res.json({
      chats: chats.map((c) => ({
        id: c.id,
        createdAt: c.createdAt,
        preview: c.messages[0]?.content?.slice(0, 120) ?? null,
      })),
      chatConfigured: chatConfigured(),
    });
  }),
);

// GET /repos/:id/chats/:chatId
reposRouter.get(
  "/:id/chats/:chatId",
  route(async (req, res) => {
    const data = await getChatMessages(req.params.id, req.params.chatId);
    if (!data) {
      res.status(404).json({ error: "Chat not found" });
      return;
    }
    res.json({
      chat: data.chat,
      messages: data.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        citations: m.citations,
        createdAt: m.createdAt,
      })),
    });
  }),
);

// POST /repos/:id/chat  { message, chatId? }
reposRouter.post(
  "/:id/chat",
  route(async (req, res) => {
    try {
      const repoId = req.params.id;
      const schema = z.object({
        message: z.string().trim().min(1).max(8000),
        chatId: z.string().optional(),
      });
      const body = schema.parse(req.body);

      const repo = await prisma.repo.findUnique({ where: { id: repoId } });
      if (!repo) {
        res.status(404).json({ error: "Repo not found" });
        return;
      }
      if (repo.status !== "ready") {
        res.status(409).json({ error: "Repository is not ready yet" });
        return;
      }

      const ai = await aiDecision(req, true);
      const result = await runChat(repoId, body.message.trim(), body.chatId, {
        allowed: ai.allowed,
        notice: ai.allowed ? undefined : ai.message,
      });
      res.status(201).json({
        ...result,
        chatConfigured: chatConfigured(),
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.flatten() });
        return;
      }
      console.error(err);
      const message = "Chat failed";
      res.status(500).json({ error: message });
    }
  }),
);

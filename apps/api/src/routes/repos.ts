import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { parseGithubUrl } from "../lib/github.js";
import { startIndexJob } from "../indexer/pipeline.js";
import { hybridSearch } from "../search/hybrid.js";
import { embeddingsConfigured, getEmbeddingProvider } from "../lib/embeddings.js";
import {
  chatConfigured,
  getChatMessages,
  listChats,
  runChat,
} from "../chat/rag.js";
import { analyzeDeadCode } from "../analysis/deadcode.js";
import { generateRepoDocs } from "../analysis/docs.js";

export const reposRouter = Router();

const importSchema = z.object({
  url: z.string().min(3),
});

// POST /repos — import by public GitHub URL, kick off indexing
reposRouter.post("/", async (req, res) => {
  try {
    const body = importSchema.parse(req.body);
    const parsed = parseGithubUrl(body.url);

    const existing = await prisma.repo.findFirst({
      where: { githubUrl: parsed.githubUrl },
      orderBy: { createdAt: "desc" },
    });

    const repo =
      existing ??
      (await prisma.repo.create({
        data: {
          githubUrl: parsed.githubUrl,
          name: parsed.name,
          status: "pending",
        },
      }));

    if (existing) {
      await prisma.repo.update({
        where: { id: existing.id },
        data: { status: "pending", error: null, fileCount: 0, indexedAt: null },
      });
    }

    const job = await prisma.job.create({
      data: {
        repoId: repo.id,
        phase: "cloning",
        progress: 0,
      },
    });

    startIndexJob(repo.id, job.id, parsed.cloneUrl);

    const fresh = await prisma.repo.findUniqueOrThrow({ where: { id: repo.id } });
    res.status(201).json({ repo: fresh, job });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.flatten() });
      return;
    }
    const message = err instanceof Error ? err.message : "Import failed";
    res.status(400).json({ error: message });
  }
});

// GET /repos
reposRouter.get("/", async (_req, res) => {
  const repos = await prisma.repo.findMany({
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
      createdAt: true,
    },
  });
  res.json({ repos });
});

// GET /repos/:id
reposRouter.get("/:id", async (req, res) => {
  const repo = await prisma.repo.findUnique({ where: { id: req.params.id } });
  if (!repo) {
    res.status(404).json({ error: "Repo not found" });
    return;
  }
  res.json({ repo });
});

// GET /repos/:id/overview — aggregate stats for dashboard
reposRouter.get("/:id/overview", async (req, res) => {
  const repoId = req.params.id;
  const repo = await prisma.repo.findUnique({ where: { id: repoId } });
  if (!repo) {
    res.status(404).json({ error: "Repo not found" });
    return;
  }

  const [symbolGroups, edgeCount, routeCount, langGroups, topSymbols, chunkCount] =
    await Promise.all([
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
});

// GET /repos/:id/job — polled for progress
reposRouter.get("/:id/job", async (req, res) => {
  const job = await prisma.job.findFirst({
    where: { repoId: req.params.id },
    orderBy: { createdAt: "desc" },
  });
  if (!job) {
    res.status(404).json({ error: "No job found" });
    return;
  }
  res.json({ job });
});

// GET /repos/:id/files — file tree listing
// GET /repos/:id/files?path=src/index.ts — single file with content
reposRouter.get("/:id/files", async (req, res) => {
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
});

// GET /repos/:id/symbols
reposRouter.get("/:id/symbols", async (req, res) => {
  const repoId = req.params.id;
  const kind = typeof req.query.kind === "string" ? req.query.kind : undefined;
  const q = typeof req.query.q === "string" ? req.query.q : undefined;
  const take = Math.min(Number(req.query.limit) || 100, 500);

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
});

// GET /repos/:id/graph — dependency graph for React Flow
reposRouter.get("/:id/graph", async (req, res) => {
  const repoId = req.params.id;
  const includeIsolated = req.query.isolated === "1" || req.query.isolated === "true";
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
            language: { in: ["typescript", "javascript"] },
          },
          select: { id: true, path: true, language: true },
        })
      : Promise.resolve([]),
  ]);

  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();
  const nodeMap = new Map<
    string,
    { id: string; path: string; language?: string | null }
  >();

  for (const e of edges) {
    nodeMap.set(e.fromFile.id, e.fromFile);
    nodeMap.set(e.toFile.id, e.toFile);
    inDegree.set(e.toFile.id, (inDegree.get(e.toFile.id) ?? 0) + 1);
    outDegree.set(e.fromFile.id, (outDegree.get(e.fromFile.id) ?? 0) + 1);
  }

  if (includeIsolated) {
    for (const f of files) {
      if (!nodeMap.has(f.id)) nodeMap.set(f.id, f);
    }
  }

  res.json({
    graph: {
      nodes: Array.from(nodeMap.values()).map((n) => ({
        id: n.id,
        path: n.path,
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
});

// GET /repos/:id/routes — Express-style API discovery
reposRouter.get("/:id/routes", async (req, res) => {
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
});

// GET /repos/:id/search?q= — hybrid keyword + vector
reposRouter.get("/:id/search", async (req, res) => {
  const repoId = req.params.id;
  const q = typeof req.query.q === "string" ? req.query.q : "";
  const limit = Number(req.query.limit) || 20;

  const repo = await prisma.repo.findUnique({ where: { id: repoId } });
  if (!repo) {
    res.status(404).json({ error: "Repo not found" });
    return;
  }
  if (!q.trim()) {
    res.status(400).json({ error: "Query parameter q is required" });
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
    const message = err instanceof Error ? err.message : "Search failed";
    res.status(500).json({ error: message });
  }
});

// GET /repos/:id/deadcode
reposRouter.get("/:id/deadcode", async (req, res) => {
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
    const message = err instanceof Error ? err.message : "Dead code analysis failed";
    res.status(500).json({ error: message });
  }
});

// POST /repos/:id/generate-docs  { polish?: boolean }
reposRouter.post("/:id/generate-docs", async (req, res) => {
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
    const docs = await generateRepoDocs(repoId, { polish: body.polish });
    res.json(docs);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.flatten() });
      return;
    }
    const message = err instanceof Error ? err.message : "Doc generation failed";
    res.status(500).json({ error: message });
  }
});

// GET /repos/:id/chats
reposRouter.get("/:id/chats", async (req, res) => {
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
});

// GET /repos/:id/chats/:chatId
reposRouter.get("/:id/chats/:chatId", async (req, res) => {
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
});

// POST /repos/:id/chat  { message, chatId? }
reposRouter.post("/:id/chat", async (req, res) => {
  try {
    const repoId = req.params.id;
    const schema = z.object({
      message: z.string().min(1).max(8000),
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

    const result = await runChat(repoId, body.message.trim(), body.chatId);
    res.status(201).json({
      ...result,
      chatConfigured: chatConfigured(),
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.flatten() });
      return;
    }
    const message = err instanceof Error ? err.message : "Chat failed";
    res.status(500).json({ error: message });
  }
});

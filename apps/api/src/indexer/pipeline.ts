import { getConfig } from "../lib/config.js";
import { expiryFrom } from "../lib/purge.js";
import fs from "node:fs/promises";
import path from "node:path";
import { simpleGit } from "simple-git";
import { prisma } from "../lib/prisma.js";
import { walkRepo } from "./walk.js";
import { parseRepoFiles } from "./parse.js";
import { chunkAndEmbedRepo } from "./embed-store.js";
import { invalidateRepoCache } from "../lib/response-cache.js";

const CLONES_DIR = process.env.CLONES_DIR
  ? path.resolve(process.env.CLONES_DIR)
  : path.resolve(process.cwd(), "clones");

const MAX_REPO_BYTES = Number(process.env.MAX_REPO_BYTES ?? 52_428_800);
const MAX_SOURCE_FILES = Number(process.env.MAX_SOURCE_FILES ?? 5_000);

async function updateJob(
  jobId: string,
  data: {
    phase?: "cloning" | "walking" | "parsing" | "embedding" | "done" | "failed";
    progress?: number;
    error?: string;
  },
) {
  await prisma.job.update({
    where: { id: jobId },
    data,
  });
}

const activeJobs = new Set<string>();

/** Number of imports still running in this process. Used by graceful shutdown. */
export function activeIndexJobs(): number {
  return activeJobs.size;
}

/**
 * M2 indexer: clone → walk → parse → chunk → embed → store.
 */
export async function runIndexJob(
  repoId: string,
  jobId: string,
  cloneUrl: string,
) {
  activeJobs.add(jobId);
  try {
    await runIndexJobInner(repoId, jobId, cloneUrl);
  } finally {
    activeJobs.delete(jobId);
  }
}

async function runIndexJobInner(
  repoId: string,
  jobId: string,
  cloneUrl: string,
) {
  const repoDir = path.join(CLONES_DIR, repoId);
  invalidateRepoCache(repoId);

  try {
    await prisma.repo.update({
      where: { id: repoId },
      data: { status: "indexing", error: null },
    });

    await updateJob(jobId, { phase: "cloning", progress: 5 });
    await fs.mkdir(CLONES_DIR, { recursive: true });
    await fs.rm(repoDir, { recursive: true, force: true });

    const git = simpleGit({ timeout: { block: 90000 } }).env({
      PATH: process.env.PATH!,
      HOME: process.env.HOME ?? "/tmp",
      GIT_TERMINAL_PROMPT: "0",
      GIT_LFS_SKIP_SMUDGE: "1",
    });
    await git.clone(cloneUrl, repoDir, ["--depth", "1", "--no-tags"]);

    const commitSha = (await simpleGit(repoDir).revparse(["HEAD"])).trim();
    let defaultBranch = "main";
    try {
      const head = await simpleGit(repoDir).revparse(["--abbrev-ref", "HEAD"]);
      defaultBranch = head.trim() || "main";
    } catch {
      // keep default
    }

    await updateJob(jobId, { phase: "walking", progress: 20 });

    const walked = await walkRepo(repoDir, {
      maxFiles: MAX_SOURCE_FILES,
      maxBytes: MAX_REPO_BYTES,
    });

    // Cascade deletes symbols/edges/routes/chunks via file relations
    await prisma.edge.deleteMany({ where: { repoId } });
    await prisma.route.deleteMany({ where: { repoId } });
    await prisma.file.deleteMany({ where: { repoId } });

    const batchSize = 50;
    for (let i = 0; i < walked.length; i += batchSize) {
      const slice = walked.slice(i, i + batchSize);
      await prisma.file.createMany({
        data: slice.map((f) => ({
          repoId,
          path: f.path,
          language: f.language,
          size: f.size,
          contentHash: f.contentHash,
          content: f.content,
        })),
      });
      const pct =
        20 + Math.floor(((i + slice.length) / Math.max(walked.length, 1)) * 25);
      await updateJob(jobId, { phase: "walking", progress: Math.min(pct, 45) });
    }

    await updateJob(jobId, { phase: "parsing", progress: 50 });

    const dbFiles = await prisma.file.findMany({
      where: { repoId },
      select: { id: true, path: true, language: true, content: true },
    });

    const pathToId = new Map(dbFiles.map((f) => [f.path, f.id]));

    const parsed = parseRepoFiles(
      dbFiles.map((f) => ({
        path: f.path,
        language: f.language,
        content: f.content ?? "",
      })),
    );

    if (parsed.parseErrors.length > 0) {
      console.warn(
        `[indexer] ${parsed.parseErrors.length} file(s) failed to parse (skipped)`,
      );
    }

    // Persist symbols
    const symbolRows: {
      fileId: string;
      kind:
        | "function"
        | "class"
        | "interface"
        | "component"
        | "route"
        | "type"
        | "export";
      name: string;
      startLine: number;
      endLine: number;
      signature: string | null;
    }[] = [];

    for (const [filePath, result] of parsed.byPath) {
      const fileId = pathToId.get(filePath);
      if (!fileId) continue;
      for (const s of result.symbols) {
        symbolRows.push({
          fileId,
          kind: s.kind,
          name: s.name,
          startLine: s.startLine,
          endLine: s.endLine,
          signature: s.signature,
        });
      }
    }

    for (let i = 0; i < symbolRows.length; i += 100) {
      await prisma.symbol.createMany({ data: symbolRows.slice(i, i + 100) });
      const pct =
        50 + Math.floor(((i + 100) / Math.max(symbolRows.length, 1)) * 25);
      await updateJob(jobId, { phase: "parsing", progress: Math.min(pct, 80) });
    }

    // Persist import edges
    const edgeRows: {
      repoId: string;
      fromFileId: string;
      toFileId: string;
      kind: "import";
    }[] = [];

    for (const e of parsed.edges) {
      const fromFileId = pathToId.get(e.fromPath);
      const toFileId = pathToId.get(e.toPath);
      if (!fromFileId || !toFileId) continue;
      edgeRows.push({ repoId, fromFileId, toFileId, kind: "import" });
    }

    for (let i = 0; i < edgeRows.length; i += 100) {
      await prisma.edge.createMany({ data: edgeRows.slice(i, i + 100) });
    }

    // Persist Express-style routes
    const routeRows: {
      repoId: string;
      method: string;
      path: string;
      fileId: string;
      line: number;
      middleware: string[];
    }[] = [];

    for (const r of parsed.routes) {
      const fileId = pathToId.get(r.filePath);
      if (!fileId) continue;
      routeRows.push({
        repoId,
        method: r.method,
        path: r.path,
        fileId,
        line: r.line,
        middleware: r.middleware,
      });
    }

    for (let i = 0; i < routeRows.length; i += 100) {
      await prisma.route.createMany({ data: routeRows.slice(i, i + 100) });
    }

    await updateJob(jobId, { phase: "parsing", progress: 78 });

    // M2: chunk + optional embeddings
    await updateJob(jobId, { phase: "embedding", progress: 80 });
    const embedStats = await chunkAndEmbedRepo(repoId, async (pct) => {
      // map 0–100 embed progress into job 80–98
      await updateJob(jobId, {
        phase: "embedding",
        progress: 80 + Math.floor(pct * 0.18),
      });
    });

    await prisma.$transaction([
      prisma.repo.update({
        where: { id: repoId },
        data: {
          status: "ready",
          fileCount: walked.length,
          defaultBranch,
          commitSha,
          indexedAt: new Date(),
          // Fixed when indexing finishes and never extended by later updates.
          expiresAt: expiryFrom(new Date(), getConfig().RETENTION_HOURS),
          error: null,
        },
      }),
      prisma.job.update({
        where: { id: jobId },
        data: { phase: "done", progress: 100 },
      }),
    ]);

    console.log(
      `[indexer] repo ${repoId}: ${walked.length} files, ${symbolRows.length} symbols, ${edgeRows.length} edges, ${routeRows.length} routes, ${embedStats.chunkCount} chunks` +
        (embedStats.skipped
          ? ` (embed skipped: ${embedStats.reason})`
          : ` embedded=${embedStats.embeddedCount} via ${embedStats.provider}`) +
        (parsed.parseErrors.length
          ? `, ${parsed.parseErrors.length} parse errors`
          : ""),
    );
  } catch (err) {
    const message =
      "Indexing failed. Check repository access, size limits and server logs.";
    console.error(err);
    console.error(`[indexer] repo ${repoId} failed:`, message);
    await prisma.repo.update({
      where: { id: repoId },
      data: { status: "failed", error: message },
    });
    await updateJob(jobId, { phase: "failed", progress: 0, error: message });
  } finally {
    await fs.rm(repoDir, { recursive: true, force: true });
    invalidateRepoCache(repoId);
  }
}

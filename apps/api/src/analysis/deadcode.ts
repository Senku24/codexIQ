import { prisma } from "../lib/prisma.js";

export type DeadFile = {
  path: string;
  fileId: string;
  symbolCount: number;
  reason: string;
  confidence: "high" | "medium" | "low";
};

export type DeadSymbol = {
  id: string;
  name: string;
  kind: string;
  path: string;
  startLine: number;
  endLine: number;
  signature: string | null;
  reason: string;
  confidence: "high" | "medium" | "low";
};

const ENTRY_RE =
  /(^|\/)(index|main|app|server|cli|bin|src\/index|pages\/_app|app\/layout)\.[jt]sx?$/i;

export function isFrameworkEntry(path: string) {
  return /(^|\/)(pages\/.+|app\/(?:.*\/)?(?:page|layout|route|error|loading|template|default|not-found|global-error))\.[jt]sx?$/i.test(
    path,
  );
}

/**
 * Heuristic dead-code detection using import graph + export references.
 * - Orphan files: zero inbound import edges (not likely entrypoints)
 * - Orphan exports: exported symbols never referenced by name in other files
 */
export async function analyzeDeadCode(repoId: string): Promise<{
  deadFiles: DeadFile[];
  deadSymbols: DeadSymbol[];
  stats: {
    fileCount: number;
    edgeCount: number;
    exportSymbolCount: number;
    orphanFileCount: number;
    orphanSymbolCount: number;
  };
}> {
  // Independent reads run in parallel: each one is a network round trip to the database.
  const [files, edges, symbols] = await Promise.all([
    prisma.file.findMany({
      where: { repoId },
      select: {
        id: true,
        path: true,
        language: true,
        content: true,
        _count: { select: { symbols: true } },
      },
    }),
    prisma.edge.findMany({
      where: { repoId },
      select: { fromFileId: true, toFileId: true },
    }),
    // Exported-looking symbols. Content is not selected here: it is read once per file below.
    prisma.symbol.findMany({
      where: {
        file: { repoId },
        kind: {
          in: ["function", "class", "component", "export", "interface", "type"],
        },
      },
      select: {
        id: true,
        name: true,
        kind: true,
        startLine: true,
        endLine: true,
        signature: true,
        fileId: true,
        file: { select: { path: true } },
      },
    }),
  ]);

  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();
  for (const f of files) {
    inDegree.set(f.id, 0);
    outDegree.set(f.id, 0);
  }
  for (const e of edges) {
    inDegree.set(e.toFileId, (inDegree.get(e.toFileId) ?? 0) + 1);
    outDegree.set(e.fromFileId, (outDegree.get(e.fromFileId) ?? 0) + 1);
  }

  const deadFiles: DeadFile[] = [];
  for (const f of files) {
    if (f.language !== "typescript" && f.language !== "javascript") continue;
    if (ENTRY_RE.test(f.path) || isFrameworkEntry(f.path)) continue;
    if ((inDegree.get(f.id) ?? 0) > 0) continue;
    // skip pure type declaration / config-ish
    if (/\.d\.ts$|config\.|setup\.|jest\.|vitest\.|eslint/i.test(f.path))
      continue;

    const hasOut = (outDegree.get(f.id) ?? 0) > 0;
    deadFiles.push({
      path: f.path,
      fileId: f.id,
      symbolCount: f._count.symbols,
      reason: hasOut
        ? "No inbound imports (module never imported, but imports others)"
        : "Isolated module — no inbound or outbound import edges",
      confidence: hasOut ? "medium" : "high",
    });
  }

  const orphanFileIds = new Set(deadFiles.map((d) => d.fileId));
  const deadSymbols: DeadSymbol[] = [];

  // Build other-file content index for name reference checks (skip self)
  const contentByFile = new Map(
    files.map((f) => [f.id, f.content ?? ""] as const),
  );

  // Identifier index: which other files mention each candidate name. One token scan per file,
  // instead of one regex scan over every file per symbol.
  const wanted = new Set(symbols.map((s) => s.name));
  const mentionedIn = new Map<string, Set<string>>();
  for (const [fid, content] of contentByFile) {
    const here = new Set<string>();
    for (const tok of content.match(/[\w$]+/g) ?? []) {
      if (wanted.has(tok)) here.add(tok);
    }
    for (const tok of here) {
      let set = mentionedIn.get(tok);
      if (!set) {
        set = new Set<string>();
        mentionedIn.set(tok, set);
      }
      set.add(fid);
    }
  }

  for (const s of symbols) {
    if (isFrameworkEntry(s.file.path)) continue;
    // Prefer true exports
    const sig = (s.signature ?? "").toLowerCase();
    const looksExported =
      s.kind === "export" ||
      sig.includes("export") ||
      // most top-level functions in libraries are exported — check file content near symbol
      (contentByFile.get(s.fileId) ?? "")
        .split(/\r?\n/)
        .slice(Math.max(0, s.startLine - 2), s.startLine + 1)
        .join("\n")
        .includes("export");

    if (!looksExported && s.kind !== "export") continue;
    // skip default anonymous
    if (s.name === "default" || s.name.length < 2) continue;

    if (orphanFileIds.has(s.fileId)) {
      deadSymbols.push({
        id: s.id,
        name: s.name,
        kind: s.kind,
        path: s.file.path,
        startLine: s.startLine,
        endLine: s.endLine,
        signature: s.signature,
        reason: "Defined in a file with zero inbound imports",
        confidence: "medium",
      });
      continue;
    }

    // Name never appears outside defining file (identifier match)
    let referenced = false;
    for (const fid of mentionedIn.get(s.name) ?? []) {
      if (fid !== s.fileId) {
        referenced = true;
        break;
      }
    }
    if (!referenced) {
      deadSymbols.push({
        id: s.id,
        name: s.name,
        kind: s.kind,
        path: s.file.path,
        startLine: s.startLine,
        endLine: s.endLine,
        signature: s.signature,
        reason: "Export name not referenced in any other indexed file",
        confidence: "low",
      });
    }
  }

  // Cap noise
  deadSymbols.sort((a, b) => {
    const conf = { high: 0, medium: 1, low: 2 };
    return (
      conf[a.confidence] - conf[b.confidence] || a.name.localeCompare(b.name)
    );
  });

  return {
    deadFiles: deadFiles.slice(0, 200),
    deadSymbols: deadSymbols.slice(0, 300),
    stats: {
      fileCount: files.length,
      edgeCount: edges.length,
      exportSymbolCount: symbols.length,
      orphanFileCount: deadFiles.length,
      orphanSymbolCount: deadSymbols.length,
    },
  };
}

import fs from "node:fs/promises";
import path from "node:path";
import ignore from "ignore";
import { createHash } from "node:crypto";

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "coverage",
  "vendor",
  ".turbo",
  ".cache",
  "out",
  ".vercel",
]);

const BINARY_EXT = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".svg",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".mp4",
  ".mp3",
  ".wasm",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".lock",
]);

const LOCKFILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  "Cargo.lock",
  "Gemfile.lock",
  "poetry.lock",
]);

export type WalkedFile = {
  path: string;
  absolutePath: string;
  size: number;
  language: string | null;
  contentHash: string;
  content: string;
};

function detectLanguage(filePath: string): string | null {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    ".ts": "typescript",
    ".tsx": "typescript",
    ".mts": "typescript",
    ".cts": "typescript",
    ".swift": "swift",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".json": "json",
    ".md": "markdown",
    ".css": "css",
    ".scss": "scss",
    ".html": "html",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".sql": "sql",
    ".py": "python",
    ".go": "go",
    ".rs": "rust",
    ".java": "java",
  };
  return map[ext] ?? null;
}

function isProbablyMinified(content: string, filePath: string): boolean {
  const base = path.basename(filePath);
  if (base.endsWith(".min.js") || base.endsWith(".min.css")) return true;
  const lines = content.split("\n");
  if (lines.length <= 3 && content.length > 5000) return true;
  return false;
}

async function loadGitignore(root: string) {
  const ig = ignore();
  ig.add([
    "node_modules/",
    ".git/",
    "dist/",
    "build/",
    ".next/",
    "coverage/",
    "*.min.js",
    "*.min.css",
  ]);
  try {
    const stat = await fs.lstat(path.join(root, ".gitignore"));
    if (!stat.isFile() || stat.size > 100000) return ig;
    const raw = await fs.readFile(path.join(root, ".gitignore"), "utf8");
    ig.add(raw);
  } catch {
    // no .gitignore
  }
  return ig;
}

export async function walkRepo(
  root: string,
  options: { maxFiles: number; maxBytes: number },
): Promise<WalkedFile[]> {
  const ig = await loadGitignore(root);
  const results: WalkedFile[] = [];
  let totalBytes = 0;

  async function walk(dir: string): Promise<void> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (results.length >= options.maxFiles) {
        throw new Error(
          `Repository exceeds ${options.maxFiles} source files (MVP cap). Try a smaller repo.`,
        );
      }

      const abs = path.join(dir, entry.name);
      const rel = path.relative(root, abs).split(path.sep).join("/");

      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
        if (ig.ignores(rel) || ig.ignores(rel + "/")) continue;
        await walk(abs);
        continue;
      }

      if (!entry.isFile()) continue;
      if (
        /^(\.env($|\.)|\.npmrc$|\.netrc$|id_rsa$)|\.(pem|key|p12|pfx)$/i.test(
          entry.name,
        )
      )
        continue;
      if (LOCKFILES.has(entry.name)) continue;
      if (BINARY_EXT.has(path.extname(entry.name).toLowerCase())) continue;
      if (ig.ignores(rel)) continue;

      const stat = await fs.stat(abs);
      if (stat.size > 1_000_000) continue; // skip huge individual files

      let content: string;
      try {
        content = await fs.readFile(abs, "utf8");
      } catch {
        continue; // binary / unreadable
      }

      if (content.includes("\0")) continue;
      if (isProbablyMinified(content, rel)) continue;

      totalBytes += Buffer.byteLength(content, "utf8");
      if (totalBytes > options.maxBytes) {
        throw new Error(
          `Repository source exceeds ~${Math.round(options.maxBytes / 1_048_576)} MB (MVP cap).`,
        );
      }

      const contentHash = createHash("sha256").update(content).digest("hex");
      results.push({
        path: rel,
        absolutePath: abs,
        size: stat.size,
        language: detectLanguage(rel),
        contentHash,
        content,
      });
    }
  }

  await walk(root);
  return results;
}

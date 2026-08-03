import path from "node:path";

const EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.jsx",
];

/**
 * Resolve a relative import specifier to a path that exists in the repo path set.
 * Returns null for bare package imports (external deps).
 */
export function resolveImportToRepoPath(
  fromFilePath: string,
  specifier: string,
  pathSet: Set<string>
): string | null {
  if (
    !specifier.startsWith("./") &&
    !specifier.startsWith("../") &&
    !specifier.startsWith("/")
  ) {
    return null; // node_modules / bare specifier
  }

  const fromDir = path.posix.dirname(fromFilePath);
  const joined = path.posix.normalize(path.posix.join(fromDir, specifier));

  for (const ext of EXTENSIONS) {
    const candidate = joined + ext;
    if (pathSet.has(candidate)) return candidate;
  }

  // Strip accidental double extensions already present
  if (pathSet.has(joined)) return joined;

  return null;
}

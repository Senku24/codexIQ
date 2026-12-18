/**
 * AST-aligned chunking: one chunk per function/class/component body.
 * Uncovered regions fall back to ~40-line windows.
 */

export type SymbolSlice = {
  id: string;
  kind: string;
  name: string;
  startLine: number;
  endLine: number;
  signature: string | null;
};

export type CodeChunk = {
  fileId: string;
  symbolId: string | null;
  content: string;
  startLine: number;
  endLine: number;
  /** Hash of content for embed dedupe */
  contentKey: string;
};

const WINDOW = 40;
const MAX_CHUNK_CHARS = 6_000;
const CHUNK_KINDS = new Set([
  "function",
  "class",
  "component",
  "interface",
  "type",
]);

function hashContent(text: string): string {
  // Fast stable key — sha256 not required for dedupe map
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  }
  return `${text.length}:${h.toString(16)}`;
}

function linesOf(content: string): string[] {
  return content.split(/\r?\n/);
}

function sliceLines(
  lines: string[],
  startLine: number,
  endLine: number,
): string {
  // 1-indexed inclusive
  const start = Math.max(0, startLine - 1);
  const end = Math.min(lines.length, endLine);
  return lines.slice(start, end).join("\n");
}

function truncate(text: string): string {
  if (text.length <= MAX_CHUNK_CHARS) return text;
  return text.slice(0, MAX_CHUNK_CHARS) + "\n/* …truncated */";
}

function header(path: string, symbol?: SymbolSlice): string {
  if (symbol) {
    return `// ${path}:${symbol.startLine}-${symbol.endLine} (${symbol.kind} ${symbol.name})\n`;
  }
  return `// ${path}\n`;
}

/**
 * Build chunks for a single file.
 */
export function chunkFile(
  fileId: string,
  path: string,
  content: string,
  symbols: SymbolSlice[],
): CodeChunk[] {
  const lines = linesOf(content);
  if (lines.length === 0 || (lines.length === 1 && lines[0] === "")) {
    return [];
  }

  const chunks: CodeChunk[] = [];
  const covered = new Array(lines.length + 1).fill(false); // 1-indexed

  const bodySymbols = symbols
    .filter((s) => CHUNK_KINDS.has(s.kind))
    .filter((s) => s.endLine >= s.startLine)
    .sort((a, b) => a.startLine - b.startLine || b.endLine - a.endLine);

  for (const sym of bodySymbols) {
    const start = Math.max(1, sym.startLine);
    const end = Math.min(lines.length, sym.endLine);
    if (end < start) continue;

    // A long symbol must not hide its tail from search.
    for (let cursor = start; cursor <= end;) {
      let last = cursor;
      let length = lines[cursor - 1].length;
      while (
        last < end &&
        last - cursor + 1 < WINDOW &&
        length + 1 + lines[last].length < MAX_CHUNK_CHARS - 512
      ) {
        length += 1 + lines[last++].length;
      }
      const prefix = header(path, { ...sym, startLine: cursor, endLine: last });
      const text = truncate(prefix + sliceLines(lines, cursor, last));
      chunks.push({
        fileId,
        symbolId: sym.id,
        content: text,
        startLine: cursor,
        endLine: last,
        contentKey: hashContent(text),
      });
      cursor = last + 1;
    }

    for (let ln = start; ln <= end; ln++) covered[ln] = true;
  }

  // Fallback windows for uncovered lines
  let ln = 1;
  while (ln <= lines.length) {
    while (ln <= lines.length && covered[ln]) ln++;
    if (ln > lines.length) break;

    const winStart = ln;
    let winEnd = Math.min(lines.length, ln + WINDOW - 1);
    // extend only through uncovered
    for (let i = winStart; i <= winEnd; i++) {
      if (covered[i]) {
        winEnd = i - 1;
        break;
      }
    }
    if (winEnd < winStart) {
      ln++;
      continue;
    }

    // skip pure-whitespace windows
    const body = sliceLines(lines, winStart, winEnd);
    if (body.trim().length > 0) {
      const text = truncate(header(path) + body);
      chunks.push({
        fileId,
        symbolId: null,
        content: text,
        startLine: winStart,
        endLine: winEnd,
        contentKey: hashContent(text),
      });
    }
    for (let i = winStart; i <= winEnd; i++) covered[i] = true;
    ln = winEnd + 1;
  }

  return chunks;
}

export function chunkRepoFiles(
  files: {
    id: string;
    path: string;
    content: string | null;
    language: string | null;
    symbols: SymbolSlice[];
  }[],
): CodeChunk[] {
  const all: CodeChunk[] = [];
  for (const f of files) {
    if (!f.content) continue;
    // Prefer source-like files; still chunk markdown/json lightly via windows only
    const symbols =
      f.language === "typescript" || f.language === "javascript"
        ? f.symbols
        : [];
    all.push(...chunkFile(f.id, f.path, f.content, symbols));
  }
  return all;
}

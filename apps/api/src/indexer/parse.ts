import {
  Node,
  Project,
  SyntaxKind,
  type SourceFile,
  type FunctionDeclaration,
  type VariableDeclaration,
  type CallExpression,
} from "ts-morph";
import { createResolver } from "./resolve.js";

export type ParsedSymbol = {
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
};

export type ParsedEdge = {
  fromPath: string;
  toPath: string;
};

export type ParsedRoute = {
  method: string;
  path: string;
  filePath: string;
  line: number;
  middleware: string[];
};

export type FileParseResult = {
  path: string;
  symbols: ParsedSymbol[];
  importSpecifiers: string[];
  routes: ParsedRoute[];
  error?: string;
};

export type RepoParseResult = {
  byPath: Map<string, FileParseResult>;
  edges: ParsedEdge[];
  routes: ParsedRoute[];
  parseErrors: { path: string; error: string }[];
  symbolCount: number;
};

const PARSEABLE = new Set(["typescript", "javascript"]);

const HTTP_METHODS = new Set([
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "options",
  "head",
  "all",
  "use",
]);

function lineOf(node: Node): { startLine: number; endLine: number } {
  const start = node.getStartLineNumber();
  const end = node.getEndLineNumber();
  return { startLine: start, endLine: end };
}

function isPascalCase(name: string): boolean {
  return /^[A-Z][A-Za-z0-9]*$/.test(name);
}

function looksLikeComponent(name: string, node: Node): boolean {
  if (!isPascalCase(name)) return false;
  const text = node.getText();
  return (
    text.includes("jsx") ||
    text.includes("tsx") ||
    /return\s*\(?\s*</.test(text) ||
    /<\w+[\s/>]/.test(text)
  );
}

function fnSignature(
  name: string,
  node: FunctionDeclaration | VariableDeclaration,
): string {
  try {
    if (Node.isFunctionDeclaration(node)) {
      const params = node
        .getParameters()
        .map((p) => p.getText())
        .join(", ");
      const ret = node.getReturnTypeNode()?.getText();
      return `function ${name}(${params})${ret ? `: ${ret}` : ""}`;
    }
    const init = node.getInitializer();
    if (
      init &&
      (Node.isArrowFunction(init) || Node.isFunctionExpression(init))
    ) {
      const params = init
        .getParameters()
        .map((p) => p.getText())
        .join(", ");
      return `const ${name} = (${params}) => …`;
    }
  } catch {
    // ignore
  }
  return name;
}

function extractSymbols(sf: SourceFile): ParsedSymbol[] {
  const symbols: ParsedSymbol[] = [];
  const seen = new Set<string>();

  const push = (s: ParsedSymbol) => {
    const key = `${s.kind}:${s.name}:${s.startLine}`;
    if (seen.has(key)) return;
    seen.add(key);
    symbols.push(s);
  };

  for (const fn of sf.getFunctions()) {
    const name = fn.getName();
    if (!name) continue;
    const { startLine, endLine } = lineOf(fn);
    const kind = looksLikeComponent(name, fn) ? "component" : "function";
    push({
      kind,
      name,
      startLine,
      endLine,
      signature: fnSignature(name, fn),
    });
  }

  for (const cls of sf.getClasses()) {
    const name = cls.getName();
    if (!name) continue;
    const { startLine, endLine } = lineOf(cls);
    push({
      kind: "class",
      name,
      startLine,
      endLine,
      signature: `class ${name}`,
    });
  }

  for (const iface of sf.getInterfaces()) {
    const name = iface.getName();
    const { startLine, endLine } = lineOf(iface);
    push({
      kind: "interface",
      name,
      startLine,
      endLine,
      signature: `interface ${name}`,
    });
  }

  for (const alias of sf.getTypeAliases()) {
    const name = alias.getName();
    const { startLine, endLine } = lineOf(alias);
    push({
      kind: "type",
      name,
      startLine,
      endLine,
      signature: `type ${name}`,
    });
  }

  for (const decl of sf.getVariableDeclarations()) {
    const name = decl.getName();
    if (!name || name.includes("{") || name.includes("[")) continue;
    const init = decl.getInitializer();
    if (!init) continue;

    if (Node.isArrowFunction(init) || Node.isFunctionExpression(init)) {
      const { startLine, endLine } = lineOf(
        decl.getVariableStatement() ?? decl,
      );
      const kind = looksLikeComponent(name, init) ? "component" : "function";
      push({
        kind,
        name,
        startLine,
        endLine,
        signature: fnSignature(name, decl),
      });
    }
  }

  // Named exports that might not be captured above
  for (const exp of sf.getExportDeclarations()) {
    for (const el of exp.getNamedExports()) {
      const name = el.getName();
      const { startLine, endLine } = lineOf(el);
      push({
        kind: "export",
        name,
        startLine,
        endLine,
        signature: `export { ${name} }`,
      });
    }
  }

  return symbols;
}

function extractImportSpecifiers(sf: SourceFile): string[] {
  const specs: string[] = [];
  for (const exp of sf.getExportDeclarations()) {
    const spec = exp.getModuleSpecifierValue();
    if (spec) specs.push(spec);
  }
  for (const imp of sf.getImportDeclarations()) {
    const m = imp.getModuleSpecifierValue();
    if (m) specs.push(m);
  }
  // dynamic import("…") and require("…")
  sf.forEachDescendant((node) => {
    if (Node.isCallExpression(node)) {
      const expr = node.getExpression();
      if (
        Node.isIdentifier(expr) &&
        expr.getText() === "require" &&
        node.getArguments().length > 0
      ) {
        const arg = node.getArguments()[0];
        if (
          Node.isStringLiteral(arg) ||
          Node.isNoSubstitutionTemplateLiteral(arg)
        ) {
          specs.push(arg.getLiteralText());
        }
      }
      if (expr.getKind() === SyntaxKind.ImportKeyword) {
        const arg = node.getArguments()[0];
        if (
          arg &&
          (Node.isStringLiteral(arg) ||
            Node.isNoSubstitutionTemplateLiteral(arg))
        ) {
          specs.push(arg.getLiteralText());
        }
      }
    }
  });
  return specs;
}

function stringArg(call: CallExpression, index: number): string | null {
  const arg = call.getArguments()[index];
  if (!arg) return null;
  if (Node.isStringLiteral(arg) || Node.isNoSubstitutionTemplateLiteral(arg)) {
    return arg.getLiteralText();
  }
  return null;
}

function middlewareNames(call: CallExpression): string[] {
  const args = call.getArguments().slice(1);
  const names: string[] = [];
  for (const arg of args) {
    if (Node.isIdentifier(arg)) names.push(arg.getText());
    else if (Node.isPropertyAccessExpression(arg)) names.push(arg.getText());
    else if (Node.isCallExpression(arg)) {
      const e = arg.getExpression();
      names.push(e.getText());
    } else if (Node.isArrowFunction(arg) || Node.isFunctionExpression(arg)) {
      names.push("(anonymous)");
    }
  }
  // Last arg is usually the handler — keep middleware as all but last if multiple
  if (names.length > 1) return names.slice(0, -1);
  if (names.length === 1 && names[0] === "(anonymous)") return [];
  return names.length > 1 ? names.slice(0, -1) : [];
}

function extractRoutes(sf: SourceFile, filePath: string): ParsedRoute[] {
  const routes: ParsedRoute[] = [];

  sf.forEachDescendant((node) => {
    if (!Node.isCallExpression(node)) return;
    const expr = node.getExpression();
    if (!Node.isPropertyAccessExpression(expr)) return;

    const method = expr.getName().toLowerCase();
    if (!HTTP_METHODS.has(method)) return;

    const target = expr.getExpression().getText();
    // Heuristic: app.*, router.*, r.*, server.*
    if (
      !/^(app|router|r|server|api|expressApp)$/i.test(target) &&
      !/\b(router|app)$/i.test(target)
    ) {
      // still allow *.Router() style chained: this.router.get — accept common patterns
      if (!/(router|app|server)$/i.test(target)) return;
    }

    const routePath = stringArg(node, 0);
    if (!routePath) return;
    // use() without path-looking string skip? keep if starts with / or is *
    if (method === "use" && !routePath.startsWith("/") && routePath !== "*") {
      // could be middleware-only use(fn) — skip non-path
      return;
    }

    const httpMethod = method === "use" ? "USE" : method.toUpperCase();
    routes.push({
      method: httpMethod,
      path: routePath,
      filePath,
      line: node.getStartLineNumber(),
      middleware: middlewareNames(node),
    });

    // Also record as symbol for discovery
  });

  return routes;
}

function parseSourceFile(
  project: Project,
  filePath: string,
  content: string,
): FileParseResult {
  try {
    // Unique in-memory path so re-indexes don't collide
    const virtualPath = filePath.replace(/\\/g, "/");
    const existing = project.getSourceFile(virtualPath);
    if (existing) project.removeSourceFile(existing);

    const sf = project.createSourceFile(virtualPath, content, {
      overwrite: true,
    });

    const symbols = extractSymbols(sf);
    const importSpecifiers = extractImportSpecifiers(sf);
    const routes = extractRoutes(sf, filePath);

    // Attach route symbols
    for (const r of routes) {
      symbols.push({
        kind: "route",
        name: `${r.method} ${r.path}`,
        startLine: r.line,
        endLine: r.line,
        signature: `${r.method} ${r.path}`,
      });
    }

    return { path: filePath, symbols, importSpecifiers, routes };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      path: filePath,
      symbols: [],
      importSpecifiers: [],
      routes: [],
      error: message,
    };
  }
}

export type ParseableFile = {
  path: string;
  language: string | null;
  content: string;
};

/**
 * Parse JS/TS files with ts-morph. Per-file isolation — never aborts the run.
 */
export function parseRepoFiles(files: ParseableFile[]): RepoParseResult {
  const project = new Project({
    useInMemoryFileSystem: true,
    compilerOptions: {
      allowJs: true,
      jsx: 4, // React
      target: 99, // ESNext
      module: 99,
      esModuleInterop: true,
      skipLibCheck: true,
      strict: false,
      noEmit: true,
    },
  });

  const byPath = new Map<string, FileParseResult>();
  const parseErrors: { path: string; error: string }[] = [];
  const allRoutes: ParsedRoute[] = [];
  let symbolCount = 0;

  const resolve = createResolver(files);

  for (const file of files) {
    const p = file.path.replace(/\\/g, "/");
    if (!file.language || !PARSEABLE.has(file.language)) {
      byPath.set(p, {
        path: p,
        symbols: [],
        importSpecifiers: [],
        routes: [],
      });
      continue;
    }

    const result = parseSourceFile(project, p, file.content);
    byPath.set(p, result);
    if (result.error) {
      parseErrors.push({ path: p, error: result.error });
    } else {
      symbolCount += result.symbols.length;
      allRoutes.push(...result.routes);
    }
  }

  const edges: ParsedEdge[] = [];
  const edgeKeys = new Set<string>();

  for (const [fromPath, result] of byPath) {
    for (const spec of result.importSpecifiers) {
      const toPath = resolve(fromPath, spec);
      if (!toPath || toPath === fromPath) continue;
      const key = `${fromPath}→${toPath}`;
      if (edgeKeys.has(key)) continue;
      edgeKeys.add(key);
      edges.push({ fromPath, toPath });
    }
  }

  return { byPath, edges, routes: allRoutes, parseErrors, symbolCount };
}

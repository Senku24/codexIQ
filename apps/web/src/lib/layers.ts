/**
 * Architectural layers inferred from file paths. Heuristic, for orientation only.
 * Colours are muted data encodings, not decoration.
 */
export type Layer =
  | "http"
  | "ui"
  | "core"
  | "data"
  | "tests"
  | "docs"
  | "config"
  | "other";

export const LAYERS: Record<Layer, { label: string; color: string; hint: string }> = {
  http: { label: "HTTP and routes", color: "#6ea8fe", hint: "Endpoints and request handling" },
  ui: { label: "UI", color: "#c79bf2", hint: "Components, pages and views" },
  core: { label: "Core logic", color: "#5fd0c0", hint: "Indexing, analysis, search, chat and helpers" },
  data: { label: "Data", color: "#e9b872", hint: "Schemas, migrations and persistence" },
  tests: { label: "Tests", color: "#8f9a8a", hint: "Automated checks" },
  docs: { label: "Docs", color: "#d3c28f", hint: "Documentation" },
  config: { label: "Config and infra", color: "#7a8473", hint: "Build, deploy and environment" },
  other: { label: "Other", color: "#5f665a", hint: "Everything else" },
};

export const LAYER_ORDER: Layer[] = [
  "http",
  "ui",
  "core",
  "data",
  "tests",
  "docs",
  "config",
  "other",
];

export function layerOf(path: string): Layer {
  const p = path.toLowerCase();
  const base = p.split("/").pop() ?? p;

  if (/(^|\/)(__tests__|tests?|spec)\//.test(p) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(base))
    return "tests";
  if (/\.mdx?$/.test(base) || /(^|\/)docs?\//.test(p)) return "docs";
  if (/(^|\/)(prisma|migrations|models|repositories|db)\//.test(p) || /\.sql$/.test(base))
    return "data";
  if (/(^|\/)(routes?|controllers?|middleware|api|server)\//.test(p)) return "http";
  if (/\.(tsx|jsx|css)$/.test(base) || /(^|\/)(components?|views?|pages?|ui)\//.test(p))
    return "ui";
  if (/(^|\/)(lib|utils?|helpers?|shared|indexer|analysis|search|chat|services?)\//.test(p))
    return "core";
  if (
    /\.(json|ya?ml|toml|lock|env[.\w-]*)$/.test(base) ||
    /^(dockerfile|compose|\.gitignore|\.dockerignore|caddyfile)/.test(base) ||
    /(^|\/)(infra|\.github|\.config)\//.test(p)
  )
    return "config";
  if (/\.[cm]?[jt]sx?$/.test(base)) return "core";
  return "other";
}

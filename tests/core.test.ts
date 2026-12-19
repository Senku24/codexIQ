import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRepoFiles } from "../apps/api/src/indexer/parse.js";
import { parseGithubUrl } from "../apps/api/src/lib/github.js";
import { isFrameworkEntry } from "../apps/api/src/analysis/deadcode.js";
import { readReport } from "../apps/web/src/lib/review.js";
import { walkRepo } from "../apps/api/src/indexer/walk.js";
import { getLlmProvider } from "../apps/api/src/lib/llm.js";
import { getEmbeddingProvider } from "../apps/api/src/lib/embeddings.js";
import { mkdtemp, symlink, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("resolve aliases, ESM output extensions, re-exports and dynamic imports", () => {
  const sources = {
    "web/tsconfig.json": '{"compilerOptions":{"paths":{"@/*":["./src/*"],},}}',
    "web/src/a.ts":
      'export * from "./bar.js"; import "@/ui"; import("./async.mjs"); require("./bar.js"); import "external";',
    "web/src/bar.ts": "export const x=1",
    "web/src/ui/index.tsx": "export function Widget(){return <div/>}",
    "web/src/async.mts": "export default 1",
    "api/a.ts": 'import "@/ui"',
  };
  const result = parseRepoFiles(
    Object.entries(sources).map(([path, content]) => ({
      path,
      content,
      language: path.endsWith(".json") ? "json" : "typescript",
    })),
  );
  assert.deepEqual(result.parseErrors, []);
  assert.deepEqual(result.edges.map((e) => e.toPath).sort(), [
    "web/src/async.mts",
    "web/src/bar.ts",
    "web/src/ui/index.tsx",
  ]);
  assert.equal(
    result.byPath.get("web/src/ui/index.tsx")?.symbols[0].kind,
    "component",
  );
});
test("framework routes are not orphan candidates", () => {
  assert.ok(isFrameworkEntry("apps/web/src/app/repos/[id]/page.tsx"));
  assert.ok(!isFrameworkEntry("src/lib/page.ts"));
});
test("public URL normalization", () => {
  assert.equal(
    parseGithubUrl("Senku24/codexIQ.git").githubUrl,
    "https://github.com/Senku24/codexIQ",
  );
  assert.throws(() => parseGithubUrl("invalid owner/project"));
});
test("sensitive filenames and links excluded", async () => {
  const root = await mkdtemp(join(tmpdir(), "walk-"));
  try {
    await writeFile(join(root, ".env.local"), "test");
    await writeFile(join(root, "index.ts"), "export {}");
    await symlink(join(root, "index.ts"), join(root, "link.ts"));
    assert.deepEqual(
      (await walkRepo(root, { maxFiles: 20, maxBytes: 500 })).map(
        (f) => f.path,
      ),
      ["index.ts"],
    );
  } finally {
    await rm(root, { recursive: true });
  }
});
test("SARIF paths and line numbers", () => {
  assert.throws(() => readReport("{}"));
  const [item] = readReport(
    JSON.stringify({
      version: "2.1.0",
      runs: [
        {
          results: [
            {
              locations: [
                {
                  physicalLocation: {
                    artifactLocation: { uri: "./a%20b.ts" },
                    region: { startLine: 12 },
                  },
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  assert.equal(item.path, "a b.ts");
  assert.equal(item.line, 12);
});
import { impact } from "../apps/web/src/lib/review.js";
import { parseCitations } from "../apps/api/src/chat/rag.js";
import { chunkFile } from "../apps/api/src/indexer/chunk.js";

test("reverse impact terminates on cycles and excludes unrelated files", () => {
  const edges = [
    ["a", "b"],
    ["b", "c"],
    ["c", "a"],
    ["x", "y"],
  ].map(([fromFileId, toFileId]) => ({ fromFileId, toFileId }));
  assert.deepEqual([...impact(edges, "c")], ["b", "a"]);
});
test("dynamic routes and duplicate citations", () => {
  const path = "app/repos/[id]/page.tsx";
  assert.deepEqual(
    parseCitations("[" + path + ":10-12] [" + path + ":10-12]"),
    [{ path, startLine: 10, endLine: 12 }],
  );
});
test("index last lines of large functions", () => {
  const body = Array(200)
    .fill("a".repeat(80))
    .concat("last statement")
    .join("\n");
  const chunks = chunkFile("id", "file.ts", body, [
    {
      id: "s",
      kind: "function",
      name: "large",
      startLine: 1,
      endLine: 201,
      signature: null,
    },
  ]);
  assert.ok(chunks.at(-1)?.content.includes("last statement"));
});

test("OpenAI is preferred for chat; embeddings are opt-in; explicit overrides are honored", () => {
  const keys = [
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
    "VOYAGE_API_KEY",
    "LLM_PROVIDER",
    "EMBEDDING_PROVIDER",
  ];
  const saved = new Map(keys.map((k) => [k, process.env[k]]));
  try {
    for (const k of keys) delete process.env[k];
    process.env.ANTHROPIC_API_KEY = "test-anthropic";
    process.env.VOYAGE_API_KEY = "test-voyage";
    assert.equal(getLlmProvider(), "anthropic");
    assert.equal(getEmbeddingProvider(), "none");

    process.env.OPENAI_API_KEY = "test-openai";
    assert.equal(getLlmProvider(), "openai");
    assert.equal(getEmbeddingProvider(), "none");
    process.env.EMBEDDING_PROVIDER = "openai";
    assert.equal(getEmbeddingProvider(), "openai");

    process.env.LLM_PROVIDER = "anthropic";
    assert.equal(getLlmProvider(), "anthropic");
    process.env.EMBEDDING_PROVIDER = "voyage";
    assert.equal(getEmbeddingProvider(), "voyage");

    delete process.env.ANTHROPIC_API_KEY;
    process.env.LLM_PROVIDER = "anthropic";
    assert.equal(getLlmProvider(), "none");
  } finally {
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

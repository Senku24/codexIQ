export type Finding = {
  level: string;
  rule: string;
  message: string;
  path: string;
  line: number;
};

export function readReport(input: string): Finding[] {
  const doc = JSON.parse(input);
  if (doc?.version !== "2.1.0" || !Array.isArray(doc.runs))
    throw Error("Expected SARIF 2.1.0.");
  const findings: Finding[] = [];
  for (const run of doc.runs) {
    if (!Array.isArray(run?.results)) throw Error("Missing results array.");
    for (const result of run.results) {
      const place = result.locations?.[0]?.physicalLocation;
      const uri = place?.artifactLocation?.uri;
      const line = place?.region?.startLine;
      findings.push({
        path:
          typeof uri === "string"
            ? decodeURIComponent(uri).replace(/^\.\//, "")
            : "",
        line: Number.isSafeInteger(line) && line > 0 ? line : 1,
        rule: String(result.ruleId ?? run.tool?.driver?.name ?? "Review"),
        level: String(result.level ?? "unspecified"),
        message: String(
          result.message?.text ??
            result.message?.markdown ??
            "See original report",
        ).slice(0, 1500),
      });
    }
  }
  return findings;
}

// Reverse breadth-first traversal. A cycle must never make the seed its own dependent.
export function impact(
  edges: { fromFileId: string; toFileId: string }[],
  seed: string,
) {
  const reverse = new Map<string, string[]>();
  for (const edge of edges) {
    const incoming = reverse.get(edge.toFileId) ?? [];
    incoming.push(edge.fromFileId);
    reverse.set(edge.toFileId, incoming);
  }
  const queue = [seed];
  const visited = new Set(queue);
  for (const id of queue) {
    for (const parent of reverse.get(id) ?? []) {
      if (visited.has(parent)) continue;
      visited.add(parent);
      queue.push(parent);
    }
  }
  visited.delete(seed);
  return visited;
}

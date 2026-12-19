/**
 * Embedding providers for code chunks.
 * EMBEDDING_PROVIDER=openai|voyage forces a provider (it is "none" if that
 * key is missing). Otherwise OpenAI text-embedding-3-small is used when
 * OPENAI_API_KEY is set, then Voyage voyage-code-3 when VOYAGE_API_KEY is set.
 * Both produce EMBEDDING_DIMS vectors. With no key, keyword search still works.
 */

export const EMBEDDING_DIMS = 1024;

export type EmbeddingProvider = "voyage" | "openai" | "none";

export function getEmbeddingProvider(): EmbeddingProvider {
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasVoyage = Boolean(process.env.VOYAGE_API_KEY?.trim());
  const forced = process.env.EMBEDDING_PROVIDER?.trim().toLowerCase();

  if (forced === "openai") return hasOpenAI ? "openai" : "none";
  if (forced === "voyage") return hasVoyage ? "voyage" : "none";
  if (hasOpenAI) return "openai";
  if (hasVoyage) return "voyage";
  return "none";
}

export function embeddingsConfigured(): boolean {
  return getEmbeddingProvider() !== "none";
}

async function embedOpenAI(texts: string[]): Promise<number[][]> {
  const key = process.env.OPENAI_API_KEY!;
  const model = process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small";

  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    signal: AbortSignal.timeout(45000),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: texts,
      dimensions: EMBEDDING_DIMS,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `OpenAI embeddings failed (${res.status}): ${body.slice(0, 300)}`,
    );
  }

  const data = (await res.json()) as {
    data: { embedding: number[]; index: number }[];
  };
  const sorted = [...data.data].sort((a, b) => a.index - b.index);
  return sorted.map((d) => d.embedding);
}

async function embedVoyage(texts: string[]): Promise<number[][]> {
  const key = process.env.VOYAGE_API_KEY!;
  const model = process.env.VOYAGE_EMBEDDING_MODEL ?? "voyage-code-3";

  const res = await fetch("https://api.voyageai.com/v1/embeddings", {
    method: "POST",
    signal: AbortSignal.timeout(45000),
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: texts,
      input_type: "document",
      output_dimension: EMBEDDING_DIMS,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `Voyage embeddings failed (${res.status}): ${body.slice(0, 300)}`,
    );
  }

  const data = (await res.json()) as {
    data: { embedding: number[]; index: number }[];
  };
  const sorted = [...data.data].sort((a, b) => a.index - b.index);
  return sorted.map((d) => d.embedding);
}

/** Query embedding (Voyage uses input_type query). */
export async function embedQuery(text: string): Promise<number[] | null> {
  const provider = getEmbeddingProvider();
  if (provider === "none") return null;

  if (provider === "voyage") {
    const key = process.env.VOYAGE_API_KEY!;
    const model = process.env.VOYAGE_EMBEDDING_MODEL ?? "voyage-code-3";
    const res = await fetch("https://api.voyageai.com/v1/embeddings", {
      method: "POST",
      signal: AbortSignal.timeout(45000),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        input: [text],
        input_type: "query",
        output_dimension: EMBEDDING_DIMS,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(
        `Voyage query embed failed (${res.status}): ${body.slice(0, 300)}`,
      );
    }
    const data = (await res.json()) as {
      data: { embedding: number[] }[];
    };
    return data.data[0].embedding;
  }

  const [vec] = await embedOpenAI([text]);
  return vec;
}

/**
 * Batch-embed documents. Dedupes by contentKey so identical chunks embed once.
 * Returns map contentKey → vector.
 */
export async function embedDocuments(
  items: { contentKey: string; text: string }[],
  options?: {
    batchSize?: number;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<Map<string, number[]>> {
  const provider = getEmbeddingProvider();
  const out = new Map<string, number[]>();
  if (provider === "none" || items.length === 0) return out;

  const unique = new Map<string, string>();
  for (const it of items) {
    if (!unique.has(it.contentKey)) unique.set(it.contentKey, it.text);
  }

  const entries = Array.from(unique.entries());
  const batchSize = options?.batchSize ?? (provider === "voyage" ? 64 : 64);
  let done = 0;

  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    const texts = batch.map(([, t]) => t.slice(0, 24_000));
    const vectors =
      provider === "voyage"
        ? await embedVoyage(texts)
        : await embedOpenAI(texts);
    for (let j = 0; j < batch.length; j++) {
      out.set(batch[j][0], vectors[j]);
    }
    done += batch.length;
    options?.onProgress?.(done, entries.length);
  }

  return out;
}

export function vectorToSql(vec: number[]): string {
  return `[${vec.join(",")}]`;
}

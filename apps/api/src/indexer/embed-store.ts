import { prisma } from "../lib/prisma.js";
import { chunkRepoFiles } from "./chunk.js";
import {
  embedDocuments,
  embeddingsConfigured,
  getEmbeddingProvider,
  vectorToSql,
} from "../lib/embeddings.js";

const WRITE_BATCH = 200;

export type EmbedStats = {
  chunkCount: number;
  embeddedCount: number;
  provider: string;
  skipped: boolean;
  reason?: string;
};

/**
 * Chunk all repo files, store rows, optionally embed into pgvector.
 */
export async function chunkAndEmbedRepo(
  repoId: string,
  onProgress?: (pct: number) => Promise<void>
): Promise<EmbedStats> {
  const files = await prisma.file.findMany({
    where: { repoId },
    select: {
      id: true,
      path: true,
      content: true,
      language: true,
      symbols: {
        select: {
          id: true,
          kind: true,
          name: true,
          startLine: true,
          endLine: true,
          signature: true,
        },
      },
    },
  });

  const chunks = chunkRepoFiles(
    files.map((f) => ({
      id: f.id,
      path: f.path,
      content: f.content,
      language: f.language,
      symbols: f.symbols.map((s) => ({
        id: s.id,
        kind: s.kind,
        name: s.name,
        startLine: s.startLine,
        endLine: s.endLine,
        signature: s.signature,
      })),
    }))
  );

  const fileIds = files.map((f) => f.id);
  if (fileIds.length > 0) {
    await prisma.chunk.deleteMany({ where: { fileId: { in: fileIds } } });
  }

  // Bulk insert chunks
  for (let i = 0; i < chunks.length; i += 100) {
    const slice = chunks.slice(i, i + 100);
    await prisma.chunk.createMany({
      data: slice.map((c) => ({
        fileId: c.fileId,
        symbolId: c.symbolId,
        content: c.content,
        startLine: c.startLine,
        endLine: c.endLine,
      })),
    });
    if (onProgress) {
      await onProgress(
        Math.min(35, Math.floor(((i + slice.length) / Math.max(chunks.length, 1)) * 35))
      );
    }
  }

  // Re-fetch with ids to attach embeddings (order not guaranteed — match by content+lines)
  const stored = await prisma.chunk.findMany({
    where: { fileId: { in: fileIds } },
    select: {
      id: true,
      content: true,
      startLine: true,
      endLine: true,
      fileId: true,
    },
  });

  // Map from content fingerprint used at chunk time
  // contentKey was not stored — rebuild from content string via same hash not available.
  // Dedupe embed by content string instead.
  const contentToIds = new Map<string, string[]>();
  for (const row of stored) {
    const list = contentToIds.get(row.content) ?? [];
    list.push(row.id);
    contentToIds.set(row.content, list);
  }

  if (!embeddingsConfigured()) {
    if (onProgress) await onProgress(100);
    return {
      chunkCount: chunks.length,
      embeddedCount: 0,
      provider: "none",
      skipped: true,
      reason:
        "No OPENAI_API_KEY or VOYAGE_API_KEY — keyword search only. Set a key and re-index for vectors.",
    };
  }

  const provider = getEmbeddingProvider();
  const uniqueItems = Array.from(contentToIds.keys()).map((text) => ({
    contentKey: text,
    text,
  }));

  const vectors = await embedDocuments(uniqueItems, {
    onProgress: async (done, total) => {
      if (onProgress) {
        await onProgress(35 + Math.floor((done / Math.max(total, 1)) * 60));
      }
    },
  });

  // One round trip per batch, not per chunk. Per-row writes made large repos crawl on a remote database.
  const pairs: { id: string; vec: string }[] = [];
  for (const [content, vec] of vectors) {
    const sqlVec = vectorToSql(vec);
    for (const id of contentToIds.get(content) ?? []) {
      pairs.push({ id, vec: sqlVec });
    }
  }

  let embeddedCount = 0;
  for (let i = 0; i < pairs.length; i += WRITE_BATCH) {
    const slice = pairs.slice(i, i + WRITE_BATCH);
    // pgvector accepts the text form '[1,2,...]' cast to vector.
    await prisma.$executeRawUnsafe(
      `UPDATE chunks AS c
         SET embedding = v.vec::vector
         FROM (SELECT unnest($1::text[]) AS id, unnest($2::text[]) AS vec) AS v
        WHERE c.id = v.id`,
      slice.map((p) => p.id),
      slice.map((p) => p.vec),
    );
    embeddedCount += slice.length;
    if (onProgress) {
      await onProgress(95 + Math.floor((embeddedCount / Math.max(pairs.length, 1)) * 4));
    }
  }

  if (onProgress) await onProgress(100);

  return {
    chunkCount: chunks.length,
    embeddedCount,
    provider,
    skipped: false,
  };
}

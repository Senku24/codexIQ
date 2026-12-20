const API_URL =
  typeof window === "undefined"
    ? (process.env.INTERNAL_API_URL ??
      process.env.NEXT_PUBLIC_API_URL ??
      "http://127.0.0.1:4000")
    : (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4000");

export type Repo = {
  id: string;
  githubUrl: string;
  name: string;
  defaultBranch: string;
  commitSha?: string | null;
  status: "pending" | "indexing" | "ready" | "failed";
  fileCount: number;
  indexedAt: string | null;
  error: string | null;
  /** When the automatic purge deletes this repository. Null when retention is off or indexing has not finished. */
  expiresAt?: string | null;
  createdAt: string;
};

export type Me = {
  user: { login: string };
  limits: { importsPerDay: number; retentionHours: number };
  ai: { enabled: boolean; used: number; limit: number };
  imports: { used: number; limit: number; resetAt: string | null };
};

/** An API error that keeps the status and body, so the UI can react to codes like `import_quota`. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly data: { code?: string; retryAt?: string | null } & Record<string, unknown>,
  ) {
    super(message);
  }
}

export type Job = {
  id: string;
  repoId: string;
  phase: "cloning" | "walking" | "parsing" | "embedding" | "done" | "failed";
  progress: number;
  error: string | null;
};

export type FileMeta = {
  id: string;
  path: string;
  language: string | null;
  size: number;
  symbolCount?: number;
};

export type SymbolInfo = {
  id: string;
  kind: string;
  name: string;
  startLine: number;
  endLine: number;
  signature: string | null;
  path?: string;
};

export type FileDetail = FileMeta & {
  content: string | null;
  contentHash: string | null;
  symbols?: SymbolInfo[];
};

export type Overview = {
  repo: Repo;
  fileCount: number;
  symbolCount: number;
  symbolsByKind: Record<string, number>;
  edgeCount: number;
  routeCount: number;
  chunkCount?: number;
  embeddingsReady?: boolean;
  embeddingProvider?: string;
  languages: Record<string, number>;
  sampleSymbols: (SymbolInfo & { path: string })[];
};

export type GraphData = {
  nodes: {
    id: string;
    path: string;
    label?: string;
    language?: string | null;
    components?: { name: string; startLine: number }[];
    inDegree?: number;
    outDegree?: number;
  }[];
  edges: {
    id: string;
    kind: string;
    from: string;
    to: string;
    fromFileId: string;
    toFileId: string;
  }[];
};

export type DeadCodeResult = {
  deadFiles: {
    path: string;
    fileId: string;
    symbolCount: number;
    reason: string;
    confidence: "high" | "medium" | "low";
  }[];
  deadSymbols: {
    id: string;
    name: string;
    kind: string;
    path: string;
    startLine: number;
    endLine: number;
    signature: string | null;
    reason: string;
    confidence: "high" | "medium" | "low";
  }[];
  stats: {
    fileCount: number;
    edgeCount: number;
    exportSymbolCount: number;
    orphanFileCount: number;
    orphanSymbolCount: number;
  };
};

export type RouteInfo = {
  id: string;
  method: string;
  path: string;
  line: number;
  middleware: string[];
  filePath: string;
};

export type SearchHit = {
  chunkId: string;
  path: string;
  startLine: number;
  endLine: number;
  content: string;
  score: number;
  source: "vector" | "keyword" | "symbol" | "path";
  symbolName?: string | null;
  symbolKind?: string | null;
};

export type SearchResult = {
  query: string;
  mode: "hybrid" | "keyword";
  embeddingProvider: string;
  hits: SearchHit[];
};

export type Citation = {
  path: string;
  startLine: number;
  endLine: number;
};

export type ChatMessage = {
  id: string;
  role: string;
  content: string;
  citations?: Citation[] | null;
  createdAt?: string;
};

export type ChatResponse = {
  chatId: string;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage & { citations: Citation[] };
  retrieval: { mode: string; hitCount: number };
  chatConfigured: boolean;
};

/** Server-side calls to a hosted API carry the shared secret. It never reaches the browser bundle. */
const SERVER_AUTH: Record<string, string> =
  typeof window === "undefined" && process.env.API_SHARED_SECRET?.trim()
    ? { "x-codexiq-token": process.env.API_SHARED_SECRET.trim() }
    : {};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...SERVER_AUTH,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === "string" ? data.error : `Request failed (${res.status})`,
      res.status,
      data,
    );
  }
  return data as T;
}

/** Fire-and-forget: warms the server cache so later tab switches are fast. */
export function warmRepo(id: string) {
  void Promise.allSettled([
    api.getOverview(id),
    api.getGraph(id),
    api.getRoutes(id),
    api.getFlows(id),
    api.getDeadCode(id),
  ]);
}

export const api = {
  // Server components pass identityHeaders() from lib/viewer.ts; browser calls go through the /api proxy.
  listRepos: (headers?: Record<string, string>) => request<{ repos: Repo[] }>("/repos", { headers }),
  getRepo: (id: string, headers?: Record<string, string>) => request<{ repo: Repo }>(`/repos/${id}`, { headers }),
  getMe: (headers?: Record<string, string>) => request<Me>("/me", { headers }),
  deleteMe: () => request<{ ok: true }>("/me", { method: "DELETE" }),
  getJob: (id: string) => request<{ job: Job }>(`/repos/${id}/job`),
  getOverview: (id: string) =>
    request<{ overview: Overview }>(`/repos/${id}/overview`),
  deleteRepo: (id: string) => request<{ ok: true }>(`/repos/${id}`, { method: "DELETE" }),
  importRepo: (url: string) =>
    request<{ repo: Repo; job: Job }>("/repos", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),
  listFiles: (id: string) =>
    request<{ files: FileMeta[] }>(`/repos/${id}/files`),
  getFile: (id: string, filePath: string) =>
    request<{ file: FileDetail }>(
      `/repos/${id}/files?path=${encodeURIComponent(filePath)}`,
    ),
  getGraph: (id: string) =>
    request<{ graph: GraphData }>(`/repos/${id}/graph?isolated=1`),
  getFlows: (id: string) =>
    request<{
      pages: { id: string; route: string; filePath: string; kind: "page" | "api" }[];
      links: { from: string; to: string; via: string }[];
    }>(`/repos/${id}/flows`),
  getRoutes: (id: string) =>
    request<{ routes: RouteInfo[] }>(`/repos/${id}/routes`),
  getSymbols: (id: string, opts?: { kind?: string; q?: string }) => {
    const params = new URLSearchParams();
    if (opts?.kind) params.set("kind", opts.kind);
    if (opts?.q) params.set("q", opts.q);
    const qs = params.toString();
    return request<{ symbols: (SymbolInfo & { path: string })[] }>(
      `/repos/${id}/symbols${qs ? `?${qs}` : ""}`,
    );
  },
  search: (id: string, q: string, limit = 20) =>
    request<SearchResult>(
      `/repos/${id}/search?q=${encodeURIComponent(q)}&limit=${limit}`,
    ),
  chat: (id: string, message: string, chatId?: string) =>
    request<ChatResponse>(`/repos/${id}/chat`, {
      method: "POST",
      body: JSON.stringify({ message, chatId }),
    }),
  listChats: (id: string) =>
    request<{
      chats: { id: string; createdAt: string; preview: string | null }[];
      chatConfigured: boolean;
    }>(`/repos/${id}/chats`),
  getChat: (id: string, chatId: string) =>
    request<{ chat: { id: string }; messages: ChatMessage[] }>(
      `/repos/${id}/chats/${chatId}`,
    ),
  getDeadCode: (id: string) => request<DeadCodeResult>(`/repos/${id}/deadcode`),
  generateDocs: (id: string, polish = false) =>
    request<{ markdown: string; polished: boolean }>(
      `/repos/${id}/generate-docs`,
      {
        method: "POST",
        body: JSON.stringify({ polish }),
      },
    ),
};

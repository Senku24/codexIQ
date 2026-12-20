import { z } from "zod";

/**
 * Validated runtime configuration. Read once at startup; the process exits on error.
 * Error messages name variables, never their values, so secrets stay out of logs.
 */
const schema = z.object({
  DATABASE_URL: z.string({ required_error: "is required" }).min(1, "is required"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_HOST: z.string().min(1).default("127.0.0.1"),
  WEB_ORIGIN: z.string().url("must be an absolute URL").default("http://localhost:3000"),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(10_000).default(20),
  /** Hours an imported repository is kept after indexing finishes, then deleted automatically. 0 keeps it until deleted by hand. */
  RETENTION_HOURS: z.coerce.number().min(0).max(24 * 365).default(24),
  /** Successful or running imports one user may start in any rolling 24 hours. */
  IMPORTS_PER_DAY: z.coerce.number().int().min(1).max(100).default(1),
  /** Master switch for paid AI calls (chat answers, doc polish). When false everything falls back to retrieval only. */
  AI_ENABLED: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  /** AI calls (chat answers and doc polish) one user may make per UTC day. */
  AI_CHATS_PER_USER_PER_DAY: z.coerce.number().int().min(0).max(10_000).default(15),
  /** AI calls across all users per UTC day. The ceiling on spend for a demo. */
  AI_DAILY_CALL_CAP: z.coerce.number().int().min(0).max(1_000_000).default(200),
  /** Comma-separated GitHub logins refused at the API. An abuse kill switch. */
  BLOCKED_GITHUB_LOGINS: z.string().default(""),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(10_000),
  /** When set, every request except /health and /readyz must send it in the x-codexiq-token header. */
  API_SHARED_SECRET: z.string().trim().min(16, "must be at least 16 characters").optional(),
});

export type Config = z.infer<typeof schema>;

let cached: Config | undefined;
/** Config for code that runs outside request handlers (the indexer). Parsed once from process.env. */
export function getConfig(): Config {
  cached ??= loadConfig();
  return cached;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // Compose passes unset optional variables as empty strings. Treat those as unset.
  const cleaned = Object.fromEntries(
    Object.entries(env).filter(([, v]) => v !== undefined && v.trim() !== ""),
  );
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((i) => `${i.path.join(".") || "env"} ${i.message}`)
      .join("; ");
    throw new Error(`Invalid configuration: ${problems}`);
  }
  return parsed.data;
}

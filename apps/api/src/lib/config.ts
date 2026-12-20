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
  /** Delete finished repositories older than this many hours. 0 keeps them until deleted by hand. */
  REPO_TTL_HOURS: z.coerce.number().min(0).max(24 * 365).default(0),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(10_000),
  /** When set, every request except /health and /readyz must send it in the x-codexiq-token header. */
  API_SHARED_SECRET: z.string().trim().min(16, "must be at least 16 characters").optional(),
});

export type Config = z.infer<typeof schema>;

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

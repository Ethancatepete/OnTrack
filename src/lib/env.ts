import { z } from 'zod';

const envSchema = z.object({
  MONGODB_URI: z.string().min(1),
  REDIS_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32),
  ENCRYPTION_KEY: z
    .string()
    .refine((value) => Buffer.from(value, 'base64').length === 32, 'ENCRYPTION_KEY must decode to exactly 32 bytes'),
  AUTH_TRUST_HOST: z.string().optional(),
  BOOTSTRAP_USER_EMAIL: z.string().email().optional(),
  BOOTSTRAP_USER_PASSWORD_HASH: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  GOOGLE_OAUTH_REDIRECT_URI: z.string().url().optional(),
  GITHUB_CLIENT_ID: z.string().min(1).optional(),
  GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
  OPENROUTER_API_KEY: z.string().min(1).optional(),
  // Email RAG — optional; the rag modules fall back to these defaults:
  CHROMA_URL: z.string().url().optional(),
  OLLAMA_BASE_URL: z.string().url().optional(),
  OLLAMA_EMBED_MODEL: z.string().min(1).optional()
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(input: Record<string, string | undefined>): Env {
  return envSchema.parse(input);
}

let cachedEnv: Env | undefined;

export function loadEnv(): Env {
  if (!cachedEnv) cachedEnv = parseEnv(process.env);
  return cachedEnv;
}

export function setEnvForTesting(env: Env): void {
  cachedEnv = env;
}

export function getEnv(): Env {
  return loadEnv();
}
import { loadEnv } from '@/lib/env';

/**
 * Local embeddings via the running Ollama server. Mirrors the raw-fetch
 * idiom of email/classifier.ts — no SDK, just POST /api/embed.
 */

const DEFAULT_OLLAMA_BASE_URL = 'http://localhost:11434';
const DEFAULT_OLLAMA_EMBED_MODEL = 'nomic-embed-text';

/** Embed a batch of texts (single Ollama call). Throws on any failure. */
export async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const env = loadEnv();
  const baseUrl = env.OLLAMA_BASE_URL ?? DEFAULT_OLLAMA_BASE_URL;
  const model = env.OLLAMA_EMBED_MODEL ?? DEFAULT_OLLAMA_EMBED_MODEL;

  const response = await fetch(`${baseUrl}/api/embed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: texts })
  });

  if (!response.ok) {
    throw new Error(`Ollama ${response.status}: ${await response.text()}`);
  }

  const data = (await response.json()) as { embeddings?: number[][] };
  if (!data.embeddings || data.embeddings.length !== texts.length) {
    throw new Error('Ollama returned an unexpected embeddings payload');
  }
  return data.embeddings;
}

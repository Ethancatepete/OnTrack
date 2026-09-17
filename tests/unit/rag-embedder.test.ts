import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { setEnvForTesting } from '@/lib/env';
import { embed } from '@/features/rag/embedder';

/**
 * Unit tests for the Ollama embedder. Only the edge is mocked (global
 * fetch); env defaults and the payload contract are the code under test.
 */

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setEnvForTesting({
    MONGODB_URI: 'mongodb://localhost:27017/towin-test?replicaSet=rs0',
    REDIS_URL: 'redis://localhost:6379',
    AUTH_SECRET: 'test-auth-secret-with-at-least-32-chars',
    ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    OPENROUTER_API_KEY: 'test-openrouter-key',
    OLLAMA_BASE_URL: 'http://ollama-test:11434',
    OLLAMA_EMBED_MODEL: 'test-embed-model'
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('embed', () => {
  test('posts one batched call to Ollama and returns the embeddings in order', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ embeddings: [[0.1, 0.2], [0.3, 0.4]] })
    });

    const result = await embed(['first text', 'second text']);

    expect(result).toEqual([
      [0.1, 0.2],
      [0.3, 0.4]
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('http://ollama-test:11434/api/embed');
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(options.body)).toEqual({
      model: 'test-embed-model',
      input: ['first text', 'second text']
    });
  });

  test('uses localhost defaults when env vars are unset', async () => {
    setEnvForTesting({
      MONGODB_URI: 'mongodb://localhost:27017/towin-test?replicaSet=rs0',
      REDIS_URL: 'redis://localhost:6379',
      AUTH_SECRET: 'test-auth-secret-with-at-least-32-chars',
      ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64')
    });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ embeddings: [[0.5]] })
    });

    await embed(['one']);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:11434/api/embed');
    expect(JSON.parse(options.body).model).toBe('nomic-embed-text');
  });

  test('returns [] without calling Ollama for an empty batch', async () => {
    const result = await embed([]);

    expect(result).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('throws with status and body on a non-OK response', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'boom' });

    await expect(embed(['text'])).rejects.toThrow('Ollama 500: boom');
  });

  test('throws on a malformed embeddings payload', async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ embeddings: [[0.1]] }) });

    await expect(embed(['a', 'b'])).rejects.toThrow('unexpected embeddings');
  });
});

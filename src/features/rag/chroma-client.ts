import { ChromaClient, type Collection } from 'chromadb';
import { loadEnv } from '@/lib/env';

/**
 * Thin wrapper over the chromadb JS client. One collection per tenant
 * (`towin_emails_{tenantId}`) is the tenant-isolation boundary — a query
 * can never cross into another tenant's vectors.
 */

const DEFAULT_CHROMA_URL = 'http://localhost:8000';
const COLLECTION_PREFIX = 'towin_emails_';

export type EmailChunkMetadata = {
  gmailId: string;
  subject: string;
  sender: string;
  receivedAt: string; // ISO string
};

export type UpsertEmailItem = {
  id: string; // gmailId
  embedding: number[];
  document: string;
  metadata: EmailChunkMetadata;
};

export type QueryMatch = {
  id: string;
  metadata: EmailChunkMetadata;
  document: string;
};

function getClient(): ChromaClient {
  const url = new URL(loadEnv().CHROMA_URL ?? DEFAULT_CHROMA_URL);
  return new ChromaClient({
    host: url.hostname,
    port: Number(url.port || 8000),
    ssl: url.protocol === 'https:'
  });
}

export function collectionName(tenantId: string): string {
  return `${COLLECTION_PREFIX}${tenantId}`;
}

async function ensureCollection(tenantId: string): Promise<Collection> {
  // embeddingFunction: null — embeddings are always passed explicitly (from
  // the Ollama embedder). Without this, chromadb instantiates its default
  // embedding function and warns on every collection touch.
  return getClient().getOrCreateCollection({
    name: collectionName(tenantId),
    embeddingFunction: null
  });
}

/** Insert or replace emails (by gmailId) in the tenant's collection. */
export async function upsertEmails(tenantId: string, items: UpsertEmailItem[]): Promise<void> {
  if (items.length === 0) return;
  const collection = await ensureCollection(tenantId);
  await collection.upsert({
    ids: items.map((i) => i.id),
    embeddings: items.map((i) => i.embedding),
    documents: items.map((i) => i.document),
    metadatas: items.map((i) => i.metadata)
  });
}

/** Nearest-neighbour search with a pre-computed query embedding. */
export async function queryEmails(
  tenantId: string,
  queryEmbedding: number[],
  k: number
): Promise<QueryMatch[]> {
  const collection = await ensureCollection(tenantId);
  const result = await collection.query({
    queryEmbeddings: [queryEmbedding],
    nResults: k,
    include: ['metadatas', 'documents']
  });

  // query() returns one inner array per query vector; we always query with one.
  const ids = result.ids[0] ?? [];
  const metadatas = result.metadatas[0] ?? [];
  const documents = result.documents[0] ?? [];

  const matches: QueryMatch[] = [];
  for (let i = 0; i < ids.length; i++) {
    // We only ever upsertEmails() EmailChunkMetadata-shaped values, so this
    // cast just narrows chromadb's generic Metadata record.
    const metadata = metadatas[i] as EmailChunkMetadata | undefined;
    const document = documents[i];
    if (!metadata || document === null || document === undefined) continue;
    matches.push({ id: ids[i], metadata, document });
  }
  return matches;
}

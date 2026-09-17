import type { Types } from 'mongoose';
import { Email } from '@/models/email';
import { embed } from './embedder';
import { upsertEmails } from './chroma-client';

/**
 * The RAG ingest path: embed emails and upsert them into the tenant's
 * Chroma collection, then record the sync in Mongo (indexedAt ledger).
 * Re-running is safe — Chroma upserts by gmailId, so the poller and the
 * backfill script converge on the same state.
 */

/** The fields indexEmails needs from an Email document (lean or full). */
export type EmailLean = {
  _id: Types.ObjectId;
  gmailId: string;
  subject: string;
  sender: string;
  receivedAt: Date;
  bodyText: string;
};

const EMBED_INPUT_CHAR_CAP = 15000;

/** The text an email is embedded (and stored in Chroma) as. */
function embedText(email: Pick<EmailLean, 'subject' | 'bodyText'>): string {
  if (!email.bodyText) return email.subject; // subject-only emails still embed
  return `${email.subject}\n\n${email.bodyText.slice(0, EMBED_INPUT_CHAR_CAP)}`;
}

export async function indexEmails(tenantId: string, emails: EmailLean[]): Promise<void> {
  if (emails.length === 0) return;

  const texts = emails.map((e) => embedText(e));
  const embeddings = await embed(texts);

  await upsertEmails(
    tenantId,
    emails.map((e, i) => ({
      id: e.gmailId,
      embedding: embeddings[i],
      document: texts[i],
      metadata: {
        gmailId: e.gmailId,
        subject: e.subject,
        sender: e.sender,
        receivedAt: new Date(e.receivedAt).toISOString()
      }
    }))
  );

  // Only mark the ledger after a successful upsert — indexedAt === null is
  // the backfill script's recovery signal.
  await Email.updateMany(
    { _id: { $in: emails.map((e) => e._id) } },
    { indexedAt: new Date() }
  );
}

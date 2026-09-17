import { google, type gmail_v1 } from 'googleapis';
import { connectToDatabase } from '@/lib/db/mongodb';
import { decryptSecret } from '@/lib/crypto/secrets';
import { loadEnv } from '@/lib/env';
import { IntegrationCredential } from '@/models/integration-credential';

export type FetchedEmail = {
  gmailId: string;
  threadId: string;
  sender: string;
  senderDomain: string;
  subject: string;
  snippet: string;
  bodyText: string;
  receivedAt: Date;
};

export class GmailClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GmailClientError';
  }
}

async function getAuthenticatedClient(tenantId: string) {
  const env = loadEnv();
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_OAUTH_REDIRECT_URI) {
    throw new GmailClientError('Google OAuth not configured');
  }

  await connectToDatabase();
  const credential = await IntegrationCredential.findOne({ tenantId, provider: 'google' }).lean();
  if (!credential) {
    throw new GmailClientError('Gmail not connected');
  }

  const refreshToken = decryptSecret(
    { ciphertext: credential.ciphertext, iv: credential.iv, tag: credential.tag },
    env.ENCRYPTION_KEY
  );

  const oauth2Client = new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REDIRECT_URI
  );
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  return google.gmail({ version: 'v1', auth: oauth2Client });
}

function extractHeader(message: gmail_v1.Schema$Message, name: string): string {
  const header = message.payload?.headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase());
  return header?.value ?? '';
}

function parseSender(from: string): { sender: string; senderDomain: string } {
  const match = from.match(/<([^>]+)>/);
  const address = (match ? match[1] : from).trim().toLowerCase();
  const domain = address.split('@')[1] ?? '';
  return { sender: address, senderDomain: domain };
}

const BODY_TEXT_CAP = 50000;

function decodePartData(data: string | undefined | null): string {
  // Gmail sends part body data as base64url, which Node's 'base64' decoder accepts.
  if (!data) return '';
  try {
    return Buffer.from(data, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

/** Depth-first walk of the MIME tree, collecting decoded text/plain and
 * text/html part contents in document order. */
function collectBodyParts(
  part: gmail_v1.Schema$MessagePart | undefined,
  plain: string[],
  html: string[]
): void {
  if (!part) return;
  const text = decodePartData(part.body?.data);
  if (text) {
    if (part.mimeType === 'text/plain') plain.push(text);
    else if (part.mimeType === 'text/html') html.push(text);
  }
  for (const child of part.parts ?? []) collectBodyParts(child, plain, html);
}

/**
 * Extract readable body text from a Gmail message payload. Prefers the first
 * text/plain part (depth-first); falls back to the first text/html part with
 * tags stripped and whitespace collapsed. Returns '' when nothing is found.
 * Capped at 50k chars to match the Email.bodyText maxlength.
 */
export function extractBodyText(payload: gmail_v1.Schema$Message['payload']): string {
  if (!payload) return '';
  const plain: string[] = [];
  const html: string[] = [];
  collectBodyParts(payload, plain, html);

  let text = plain[0];
  if (text === undefined) {
    text = html[0]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ?? '';
  }
  return text.slice(0, BODY_TEXT_CAP);
}

export async function fetchUnreadEmailsSince(tenantId: string, sinceMs: number): Promise<FetchedEmail[]> {
  const gmail = await getAuthenticatedClient(tenantId);
  const query = `after:${Math.floor(sinceMs / 1000)}`;

  console.log(`[gmail-client] tenant=${tenantId} querying Gmail: ${query}`);

  const listResponse = await gmail.users.messages.list({
    userId: 'me',
    q: query,
    maxResults: 50
  });

  const messages = listResponse.data.messages ?? [];
  console.log(`[gmail-client] tenant=${tenantId} Gmail returned ${messages.length} message IDs`);
  if (messages.length === 0) return [];

  // Use allSettled so one failing message.get doesn't abort the entire batch
  const results = await Promise.allSettled(
    messages.map(async (m) => {
      if (!m.id) return null;
      // format 'full' returns the MIME payload (body parts) at the same
      // per-message quota cost as the old 'metadata' calls.
      const full = await gmail.users.messages.get({
        userId: 'me',
        id: m.id,
        format: 'full'
      });
      const { sender, senderDomain } = parseSender(extractHeader(full.data, 'From'));
      const subject = extractHeader(full.data, 'Subject') || '(no subject)';
      const internalDate = full.data.internalDate ? Number(full.data.internalDate) : Date.now();

      return {
        gmailId: m.id,
        threadId: m.threadId ?? m.id,
        sender,
        senderDomain,
        subject,
        snippet: full.data.snippet ?? '',
        bodyText: extractBodyText(full.data.payload),
        receivedAt: new Date(internalDate)
      } satisfies FetchedEmail;
    })
  );

  const details = results
    .filter((r): r is PromiseFulfilledResult<FetchedEmail | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((d): d is FetchedEmail => d !== null);

  const failedCount = results.filter((r) => r.status === 'rejected').length;
  if (failedCount > 0) {
    console.warn(`[gmail-client] tenant=${tenantId} ${failedCount} message fetches failed`);
  }
  console.log(`[gmail-client] tenant=${tenantId} successfully fetched ${details.length} emails`);

  return details;
}

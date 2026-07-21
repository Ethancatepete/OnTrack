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
      const full = await gmail.users.messages.get({
        userId: 'me',
        id: m.id,
        format: 'metadata',
        metadataHeaders: ['From', 'Subject', 'Date']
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

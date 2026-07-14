import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { loadEnv } from '@/lib/env';
import { decryptSecret, type EncryptedSecret } from '@/lib/crypto/secrets';
import { IntegrationCredential } from '@/models/integration-credential';
import { fetchAuthenticatedUserLogin } from '@/connectors/github/client';
import { fetchContributionCalendar } from '@/connectors/github/contributions';
import { deriveStreakAttention } from '@/connectors/github/streak-attention';

export async function GET() {
  try {
    const actor = await requireActor();
    const cred = await IntegrationCredential.findOne({ tenantId: actor.tenantId, provider: 'github' }).lean();
    if (!cred) {
      return NextResponse.json({ error: 'No GitHub credential stored' }, { status: 404 });
    }
    const token = decryptSecret(
      { ciphertext: cred.ciphertext, iv: cred.iv, tag: cred.tag } satisfies EncryptedSecret,
      loadEnv().ENCRYPTION_KEY
    );
    const username = await fetchAuthenticatedUserLogin(token);
    const calendar = await fetchContributionCalendar(token, username);

    // Derive streak-at-risk attention item if yesterday had 0 contributions.
    // Non-blocking — failures here don't break the graph render.
    await deriveStreakAttention(actor.tenantId, calendar).catch((error) => {
      console.error('[contributions] failed to derive streak attention', error);
    });

    return NextResponse.json(calendar);
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
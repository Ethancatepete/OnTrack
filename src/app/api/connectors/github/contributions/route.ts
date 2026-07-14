import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { loadEnv } from '@/lib/env';
import { decryptSecret, type EncryptedSecret } from '@/lib/crypto/secrets';
import { IntegrationCredential } from '@/models/integration-credential';
import { fetchAuthenticatedUserLogin } from '@/connectors/github/client';
import { fetchContributionCalendar, fetchContributionStats } from '@/connectors/github/contributions';
import { deriveStreakAttention } from '@/connectors/github/streak-attention';

export async function GET(request: Request) {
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

    // Optional `?year=YYYY` selects a calendar year; omit for rolling 365-day view.
    const url = new URL(request.url);
    const yearParam = url.searchParams.get('year');
    const year = yearParam ? Number.parseInt(yearParam, 10) : undefined;
    if (year !== undefined && (!Number.isFinite(year) || year < 2008 || year > new Date().getUTCFullYear())) {
      return NextResponse.json({ error: 'Invalid year' }, { status: 400 });
    }

    const [calendar, stats] = await Promise.all([
      fetchContributionCalendar(token, username, year),
      fetchContributionStats(token, username)
    ]);

    // Derive streak-at-risk attention item if yesterday had 0 contributions.
    // Only runs for the rolling view (no year param) — past-year views don't include today.
    // Non-blocking — failures here don't break the graph render.
    if (year === undefined) {
      await deriveStreakAttention(actor.tenantId, calendar).catch((error) => {
        console.error('[contributions] failed to derive streak attention', error);
      });
    }

    return NextResponse.json({ ...calendar, stats });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
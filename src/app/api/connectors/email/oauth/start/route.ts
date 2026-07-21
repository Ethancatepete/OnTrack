import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { loadEnv } from '@/lib/env';

const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export async function GET() {
  try {
    const actor = await requireActor();
    const env = loadEnv();

    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_OAUTH_REDIRECT_URI) {
      return NextResponse.json({ error: 'Google OAuth not configured' }, { status: 500 });
    }

    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: env.GOOGLE_OAUTH_REDIRECT_URI,
      response_type: 'code',
      scope: GMAIL_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      state: actor.tenantId
    });

    return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

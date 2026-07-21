import { type NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { requireActor } from '@/lib/auth/authorization';
import { connectToDatabase } from '@/lib/db/mongodb';
import { loadEnv } from '@/lib/env';
import { encryptSecret } from '@/lib/crypto/secrets';
import { IntegrationCredential } from '@/models/integration-credential';

export async function GET(request: NextRequest) {
  try {
    const actor = await requireActor();
    const env = loadEnv();

    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_OAUTH_REDIRECT_URI) {
      return NextResponse.json({ error: 'Google OAuth not configured' }, { status: 500 });
    }

    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    if (error) {
      return NextResponse.redirect(new URL(`/?email_error=${encodeURIComponent(error)}`, request.url));
    }
    if (!code) {
      return NextResponse.json({ error: 'Missing authorization code' }, { status: 400 });
    }
    if (state !== actor.tenantId) {
      return NextResponse.json({ error: 'State mismatch' }, { status: 400 });
    }

    const oauth2Client = new google.auth.OAuth2(
      env.GOOGLE_CLIENT_ID,
      env.GOOGLE_CLIENT_SECRET,
      env.GOOGLE_OAUTH_REDIRECT_URI
    );

    const { tokens } = await oauth2Client.getToken(code);
    if (!tokens.refresh_token) {
      return NextResponse.json(
        { error: 'No refresh token returned. Revoke app access in your Google account and try again.' },
        { status: 400 }
      );
    }

    const encrypted = encryptSecret(tokens.refresh_token, env.ENCRYPTION_KEY);

    await connectToDatabase();
    await IntegrationCredential.findOneAndUpdate(
      { tenantId: actor.tenantId, provider: 'google' },
      {
        $set: {
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          tag: encrypted.tag
        }
      },
      { upsert: true, new: true }
    );

    return NextResponse.redirect(new URL('/?email_connected=1', request.url));
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.redirect(new URL('/api/auth/signin', request.url));
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

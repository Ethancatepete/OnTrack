import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActor } from '@/lib/auth/authorization';
import { loadEnv } from '@/lib/env';
import { encryptSecret } from '@/lib/crypto/secrets';
import { IntegrationCredential } from '@/models/integration-credential';

const savePatSchema = z.object({ pat: z.string().min(1).max(200) });

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    const body = savePatSchema.parse(await request.json());
    const encrypted = encryptSecret(body.pat, loadEnv().ENCRYPTION_KEY);
    await IntegrationCredential.findOneAndUpdate(
      { tenantId: actor.tenantId, provider: 'github' },
      {
        $set: {
          tenantId: actor.tenantId,
          provider: 'github',
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          tag: encrypted.tag
        }
      },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE() {
  try {
    const actor = await requireActor();
    await IntegrationCredential.deleteOne({ tenantId: actor.tenantId, provider: 'github' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
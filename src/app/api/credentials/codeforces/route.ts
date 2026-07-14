import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActor } from '@/lib/auth/authorization';
import { IntegrationSetting } from '@/models/integration-setting';

const saveHandleSchema = z.object({ handle: z.string().min(1).max(50) });

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    const body = saveHandleSchema.parse(await request.json());
    await IntegrationSetting.findOneAndUpdate(
      { tenantId: actor.tenantId, provider: 'codeforces' },
      {
        $set: {
          tenantId: actor.tenantId,
          provider: 'codeforces',
          config: { handle: body.handle }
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

export async function GET() {
  try {
    const actor = await requireActor();
    const setting = await IntegrationSetting.findOne({
      tenantId: actor.tenantId,
      provider: 'codeforces'
    }).lean();
    return NextResponse.json({ handle: setting?.config?.handle ?? null });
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
    await IntegrationSetting.deleteOne({ tenantId: actor.tenantId, provider: 'codeforces' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

import { auth } from '@/lib/auth';

export type Actor = { userId: string; tenantId: string; role: 'owner' | 'member' };

export async function requireActor(): Promise<Actor> {
  const session = await auth();
  const user = session?.user as { id?: string; tenantId?: string; role?: string } | undefined;
  if (!user?.id || !user.tenantId || !user.role) throw new Error('UNAUTHENTICATED');
  if (user.role !== 'owner' && user.role !== 'member') throw new Error('UNAUTHENTICATED');
  return { userId: user.id, tenantId: user.tenantId, role: user.role };
}
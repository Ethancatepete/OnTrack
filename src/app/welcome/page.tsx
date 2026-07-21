import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { WelcomeClient } from './welcome-client';

export const dynamic = 'force-dynamic';

export default async function WelcomePage() {
  const session = await auth();
  if (session?.user) redirect('/');

  return <WelcomeClient />;
}

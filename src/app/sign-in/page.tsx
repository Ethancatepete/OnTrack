'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import Link from 'next/link';

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    const result = await signIn('credentials', { email, password, redirect: false });
    setLoading(false);

    if (result?.error) {
      setError('Invalid email or password');
      return;
    }
    router.push('/');
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F5F1E8] flex items-center justify-center px-6">
      {/* Header */}
      <div className="fixed top-0 left-0 right-0 border-b border-[#1A1A1A] bg-[#0A0A0A] z-50">
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between">
          <Link href="/welcome" className="font-[family-name:var(--font-bebas)] text-2xl tracking-wider hover:text-[#D93325] transition-colors">
            TOWIN
          </Link>
        </div>
      </div>

      {/* Sign-in form */}
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="font-[family-name:var(--font-bebas)] text-6xl tracking-tight mb-3">
            ENTER
          </h1>
          <p className="text-[#6B6660] text-sm font-[family-name:var(--font-inter)]">
            Sign in to track your streaks
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="email" className="block text-xs font-[family-name:var(--font-mono)] text-[#A67C52] mb-2 uppercase tracking-wider">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#1A1A1A] border border-[#A67C52]/30 px-4 py-3 text-[#F5F1E8] font-[family-name:var(--font-mono)] text-sm focus:outline-none focus:border-[#D93325] transition-colors placeholder:text-[#6B6660]"
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-[family-name:var(--font-mono)] text-[#A67C52] mb-2 uppercase tracking-wider">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#1A1A1A] border border-[#A67C52]/30 px-4 py-3 text-[#F5F1E8] font-[family-name:var(--font-mono)] text-sm focus:outline-none focus:border-[#D93325] transition-colors placeholder:text-[#6B6660]"
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div role="alert" className="bg-[#D93325]/10 border border-[#D93325] px-4 py-3 text-sm text-[#D93325] font-[family-name:var(--font-mono)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#D93325] text-[#0A0A0A] px-6 py-3 font-[family-name:var(--font-bebas)] text-xl tracking-wider hover:bg-[#F5F1E8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'SIGNING IN...' : 'SIGN IN'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <Link
            href="/welcome"
            className="text-xs text-[#6B6660] hover:text-[#A67C52] transition-colors font-[family-name:var(--font-mono)]"
          >
            ← Back to home
          </Link>
        </div>

        {/* Dev credentials hint (only in development) */}
        {process.env.NODE_ENV === 'development' && (
          <div className="mt-8 bg-[#1A1A1A] border border-[#A67C52]/20 p-4">
            <div className="text-xs font-[family-name:var(--font-mono)] text-[#A67C52] mb-2">DEV CREDENTIALS</div>
            <div className="text-xs font-[family-name:var(--font-mono)] text-[#6B6660] space-y-1">
              <div>Email: <span className="text-[#F5F1E8]">test@towin.local</span></div>
              <div>Password: <span className="text-[#F5F1E8]">test</span></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import Link from 'next/link';

type OAuthProvider = 'google' | 'github';

type ProviderInfo = { id: string; type: string };

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z" />
      <path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z" />
      <path fill="#FBBC05" d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24s.85 6.91 2.34 9.88l7.35-5.7z" />
      <path fill="#EA4335" d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z" />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function OAuthButton({
  label,
  icon,
  pending,
  disabled,
  onClick
}: {
  label: string;
  icon: React.ReactNode;
  pending: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Continue with ${label}`}
      aria-busy={pending}
      className="relative w-full flex items-center justify-center bg-[#1A1A1A] border border-[#A67C52]/30 px-4 py-3 font-[family-name:var(--font-mono)] text-xs uppercase tracking-wider text-[#F5F1E8] hover:border-[#A67C52] transition-colors focus-visible:outline-none focus-visible:border-[#D93325] focus-visible:ring-1 focus-visible:ring-[#D93325] disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <span className="absolute left-4 flex items-center">{icon}</span>
      <span>{pending ? 'Redirecting...' : `Continue with ${label}`}</span>
    </button>
  );
}

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [oauthPending, setOauthPending] = useState<OAuthProvider | null>(null);
  // OAuth buttons render only for providers the backend actually registered;
  // unconfigured providers would dead-end on /api/auth/error?error=Configuration.
  const [oauthAvailable, setOauthAvailable] = useState<ProviderInfo[]>([]);

  useEffect(() => {
    fetch('/api/auth/providers')
      .then((res) => (res.ok ? res.json() : {}))
      .then((providers: Record<string, ProviderInfo>) =>
        setOauthAvailable(
          Object.values(providers ?? {}).filter((p) => p.type === 'oidc' || p.type === 'oauth')
        )
      )
      .catch(() => setOauthAvailable([]));
  }, []);

  const showGoogle = oauthAvailable.some((p) => p.id === 'google');
  const showGithub = oauthAvailable.some((p) => p.id === 'github');

  const busy = loading || oauthPending !== null;

  async function handleOAuth(provider: OAuthProvider) {
    setError(null);
    setOauthPending(provider);
    try {
      // Auth.js returns to the referrer after OAuth unless redirectTo is set —
      // without it a successful login lands right back on /sign-in.
      // This promise never settles on success; the browser navigates away.
      await signIn(provider, { redirectTo: '/' });
    } catch {
      setOauthPending(null);
      setError('Could not reach the sign-in provider. Please try again.');
    }
  }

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

        {(showGoogle || showGithub) && (
          <div className="space-y-3">
            {showGoogle && (
              <OAuthButton
                label="Google"
                icon={<GoogleMark />}
                pending={oauthPending === 'google'}
                disabled={busy}
                onClick={() => handleOAuth('google')}
              />
            )}
            {showGithub && (
              <OAuthButton
                label="GitHub"
                icon={<GitHubMark />}
                pending={oauthPending === 'github'}
                disabled={busy}
                onClick={() => handleOAuth('github')}
              />
            )}
          </div>
        )}

        {(showGoogle || showGithub) && (
          <div className="flex items-center gap-4 my-6" aria-hidden="true">
            <span className="h-px flex-1 bg-[#A67C52]/20" />
            <span className="text-[10px] font-[family-name:var(--font-mono)] uppercase tracking-widest text-[#6B6660]">
              Or
            </span>
            <span className="h-px flex-1 bg-[#A67C52]/20" />
          </div>
        )}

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
              disabled={busy}
              className="w-full bg-[#1A1A1A] border border-[#A67C52]/30 px-4 py-3 text-[#F5F1E8] font-[family-name:var(--font-mono)] text-sm focus:outline-none focus:border-[#D93325] transition-colors placeholder:text-[#6B6660] disabled:opacity-50"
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
              disabled={busy}
              className="w-full bg-[#1A1A1A] border border-[#A67C52]/30 px-4 py-3 text-[#F5F1E8] font-[family-name:var(--font-mono)] text-sm focus:outline-none focus:border-[#D93325] transition-colors placeholder:text-[#6B6660] disabled:opacity-50"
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
            disabled={busy}
            className="w-full bg-[#D93325] text-[#0A0A0A] px-6 py-3 font-[family-name:var(--font-bebas)] text-xl tracking-wider hover:bg-[#F5F1E8] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F5F1E8] disabled:opacity-50 disabled:cursor-not-allowed"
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

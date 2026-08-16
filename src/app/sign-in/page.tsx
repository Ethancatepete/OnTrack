'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import Link from 'next/link';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';

type OAuthProvider = 'google' | 'github';

type ProviderInfo = { id: string; type: string };

/* ── Dot-matrix background ───────────────────────────────────────────
   Port of the inspiration login's WebGL dot shader to Canvas 2D + RAF
   (the project's welcome-heatmap pattern — no new dependencies). Same
   behaviour: 20px grid cells, 6px dots, hash-randomised opacity tiers,
   an intro wave that lights dots ring-by-ring from the centre, and a
   slow reshuffle every ~5s. Palette is ToWin's heat ramp: ash → bronze
   → blood, with bone for the brightest tier. Reduced motion draws one
   static frame and never starts the loop. ──────────────────────────── */

const DOT = {
  cell: 20,
  size: 6,
  reshuffleSeconds: 5,
  fadeSeconds: 0.6,
  // Intro ring deliberately slower than the shader's sub-second sweep
  // (distCoef 0.01 / speed 3 finished in ~0.23s on 1080p — imperceptible).
  intro: { distCoef: 0.045, jitter: 0.5, speed: 1.0, rim: 0.15 },
  opacityTiers: [0.3, 0.3, 0.3, 0.5, 0.5, 0.5, 0.8, 0.8, 0.8, 1.0]
} as const;

// Color is chosen per-cell (stable across reshuffles) from the heat ramp,
// mirroring the shader's u_colors[int(show_offset * 6)] pick — decoupled
// from opacity so dim dots stay warm-toned instead of near-black.
const DOT_COLORS = ['#4A4238', '#6B6660', '#6B6660', '#8A7A62', '#A67C52', '#D93325'] as const;

/** Deterministic hash of a grid cell — the shader's `random(vec2)`. */
function cellHash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function DotMatrixBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId: number;
    let disposeResize: (() => void) | undefined;

    const drawFrame = (elapsed: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cell = DOT.cell;
      const size = DOT.size;

      // Centre the residual partial cell, as the shader's st offset does.
      const offX = Math.abs(Math.floor((w % cell) - size) / 2);
      const offY = Math.abs(Math.floor((h % cell) - size) / 2);

      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      const centerX = cols / 2;
      const centerY = rows / 2;

      for (let gx = 0; gx < cols; gx++) {
        for (let gy = 0; gy < rows; gy++) {
          const showOffset = cellHash(gx, gy);

          // Per-cell staggered reshuffle: each cell's epoch counter runs on
          // its own hash-shifted clock, so flips are scattered continuously
          // instead of one global snap. The last 0.6s of each cell-cycle
          // crossfades old tier opacity into the next tier's.
          const cellClock = elapsed / DOT.reshuffleSeconds + showOffset;
          const epoch = Math.floor(cellClock);
          const curRoll = cellHash(gx * 7 + epoch * 13, gy * 5 + epoch * 11);
          const curTier = Math.min(9, Math.floor(curRoll * 10));
          const nextRoll = cellHash(gx * 7 + (epoch + 1) * 13, gy * 5 + (epoch + 1) * 11);
          const nextTier = Math.min(9, Math.floor(nextRoll * 10));
          // Fade window: last fadeSeconds of each cell-cycle, expressed in
          // cycle units (fadeSeconds / reshuffleSeconds), so the crossfade
          // lasts exactly fadeSeconds of real time.
          const fadeWindow = DOT.fadeSeconds / DOT.reshuffleSeconds;
          const fade = Math.min(1, (1 - (cellClock % 1)) / fadeWindow);
          const opacityBase =
            DOT.opacityTiers[curTier] +
            (DOT.opacityTiers[nextTier] - DOT.opacityTiers[curTier]) * fade;

          // Intro wave: expanding ring from centre, slowed so the ~3s sweep
          // is actually watchable. After the ring passes, dots stay lit.
          const distFromCenter = Math.hypot(gx - centerX, gy - centerY);
          const timingOffset =
            distFromCenter * DOT.intro.distCoef + showOffset * DOT.intro.jitter;
          const progress = elapsed * DOT.intro.speed - timingOffset;
          if (progress < 0) continue; // not lit yet
          const isRim = progress < DOT.intro.rim; // riding the expanding ring
          const boost = isRim ? 1.25 : 1;

          const opacity = Math.min(1, opacityBase * boost);
          if (opacity <= 0.05) continue;

          // Stable per-cell color from the heat ramp (6 buckets, like the
          // shader's u_colors[int(show_offset * 6.0)]).
          ctx.fillStyle = DOT_COLORS[Math.min(5, Math.floor(showOffset * 6))];
          ctx.globalAlpha = opacity;
          ctx.fillRect(
            offX + gx * cell + (cell - size) / 2,
            offY + gy * cell + (cell - size) / 2,
            size,
            size
          );
        }
      }
      ctx.globalAlpha = 1;
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Static frame at t=6s: fully introduced, one settled epoch.
      drawFrame(6);
      const onResize = () => drawFrame(6);
      window.addEventListener('resize', onResize);
      disposeResize = () => window.removeEventListener('resize', onResize);
      return disposeResize;
    }

    const start = performance.now();
    const animate = () => {
      drawFrame((performance.now() - start) / 1000);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    const onResize = () => drawFrame((performance.now() - start) / 1000);
    window.addEventListener('resize', onResize);
    disposeResize = () => window.removeEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(rafId);
      disposeResize?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
    />
  );
}

/* ── OAuth marks (inline SVG, unchanged) ───────────────────────────── */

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
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

/* ── Inline stroke icons (lucide outlines, no dependency) ──────────── */

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6660]">
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6660]">
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" x2="22" y1="2" y2="22" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B6660]">
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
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
      aria-label={label}
      aria-busy={pending}
      className="relative flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#A67C52]/30 bg-[#0A0A0A] text-sm font-medium text-[#F5F1E8] transition-colors hover:border-[#A67C52] hover:bg-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#121212] focus-visible:ring-[#D93325] disabled:cursor-not-allowed disabled:opacity-50"
    >
      {icon}
      <span>{pending ? 'Redirecting…' : label}</span>
    </button>
  );
}

/* ── Page ──────────────────────────────────────────────────────────── */

export default function SignInPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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

    if (mode === 'signup') {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password })
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error === 'EMAIL_TAKEN' ? 'That email is already registered — sign in instead.' : data.error === 'WEAK_PASSWORD' ? 'Password must be at least 8 characters.' : 'Could not create the account. Please try again.');
          setLoading(false);
          return;
        }
        // Account created — fall through to the credentials sign-in so the
        // user lands in a session without a second form submit.
        const result = await signIn('credentials', { email, password, redirect: false });
        setLoading(false);
        if (result?.error) {
          setMode('signin');
          setError('Account created, but sign-in failed. Please sign in.');
          return;
        }
        router.push('/');
        router.refresh();
        return;
      } catch {
        setLoading(false);
        setError('Could not reach the server. Please try again.');
        return;
      }
    }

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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0A0A0A] px-6 py-12 text-[#F5F1E8]">
      {/* Dot-matrix field + vignette (inspiration: WebGL dots + radial dark) */}
      <DotMatrixBackground />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, rgba(10,10,10,0.78) 0%, rgba(10,10,10,0) 100%)'
        }}
      />

      {/* Modal card */}
      <div className="relative z-10 w-full max-w-md">
        <div className="rounded-2xl border border-[#A67C52]/25 bg-[#121212] p-8 shadow-[0_10px_40px_rgba(0,0,0,0.8)]">
          {/* Logo + heading, centred like the inspiration card */}
          <div className="mb-8 flex flex-col items-center text-center">
            <Link
              href="/welcome"
              className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-[#A67C52]/40 bg-[#1A1A1A] font-[family-name:var(--font-bebas)] text-xl tracking-wider text-[#F5F1E8] transition-colors hover:border-[#A67C52] hover:text-[#D93325]"
              aria-label="ToWin home"
            >
              TW
            </Link>
            <h1 className="font-[family-name:var(--font-bebas)] text-5xl leading-none tracking-tight">
              {mode === 'signup' ? 'JOIN' : 'ENTER'}
            </h1>
            <p className="mt-2 text-sm text-[#6B6660] font-[family-name:var(--font-inter)]">
              {mode === 'signup' ? 'Create an account and start your streak' : 'Sign in to track your streaks'}
            </p>
          </div>

          {/* Login / Sign-up switcher — the project's radiogroup primitive */}
          <div className="mb-6 flex justify-center">
            <SegmentedToggle
              options={[
                { value: 'signin' as const, label: 'Log In' },
                { value: 'signup' as const, label: 'Sign Up' }
              ]}
              value={mode}
              onChange={setMode}
              label="Choose sign in or sign up"
            />
          </div>

          {/* Keyed remount on mode change: the form fades+drifts up into
              place, so the signin↔signup swap reads as one crossfade under
              the sliding thumb. Reduced-motion users skip the animation
              (globals.css pins animation-duration to ~0). */}
          <form
            key={mode}
            onSubmit={handleSubmit}
            className="mode-fade space-y-4"
          >
            {mode === 'signup' && (
              <div>
                <label htmlFor="name" className="mb-2 block font-[family-name:var(--font-mono)] text-xs uppercase tracking-wider text-[#A67C52]">
                  Name
                </label>
                <div className="relative">
                  <UserIcon />
                  <input
                    id="name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={busy}
                    className="h-11 w-full rounded-lg border border-[#A67C52]/30 bg-[#0A0A0A] pl-10 pr-4 text-sm text-[#F5F1E8] transition-colors placeholder:text-[#6B6660] focus:border-[#D93325] focus:outline-none disabled:opacity-50"
                    placeholder="Jordan Reyes"
                    autoComplete="name"
                  />
                </div>
              </div>
            )}
            <div>
              <label htmlFor="email" className="mb-2 block font-[family-name:var(--font-mono)] text-xs uppercase tracking-wider text-[#A67C52]">
                Email
              </label>
              <div className="relative">
                <MailIcon />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                  className="h-11 w-full rounded-lg border border-[#A67C52]/30 bg-[#0A0A0A] pl-10 pr-4 text-sm text-[#F5F1E8] transition-colors placeholder:text-[#6B6660] focus:border-[#D93325] focus:outline-none disabled:opacity-50"
                  placeholder="jordan.reyes@gmail.com"
                  autoComplete="email"
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="password" className="block font-[family-name:var(--font-mono)] text-xs uppercase tracking-wider text-[#A67C52]">
                  Password
                </label>
              </div>
              <div className="relative">
                <LockIcon />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  className="h-11 w-full rounded-lg border border-[#A67C52]/30 bg-[#0A0A0A] pl-10 pr-12 text-sm text-[#F5F1E8] transition-colors placeholder:text-[#6B6660] focus:border-[#D93325] focus:outline-none disabled:opacity-50"
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-[#6B6660] transition-colors hover:text-[#F5F1E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93325]"
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-[#D93325] bg-[#D93325]/10 px-4 py-3 font-[family-name:var(--font-mono)] text-sm text-[#D93325]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-3 flex h-10 w-full items-center justify-center rounded-lg bg-[#D93325] font-[family-name:var(--font-bebas)] text-lg tracking-wider text-[#0A0A0A] transition-colors hover:bg-[#F5F1E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F1E8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121212] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {mode === 'signup' ? 'SIGN UP' : loading ? 'SIGNING IN…' : 'SIGN IN'}
            </button>
          </form>

          {(showGoogle || showGithub) && (
            <div className="relative mt-6" aria-hidden="true">
              <div className="h-px w-full bg-[#A67C52]/20" />
              <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 bg-[#121212] px-3 font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-widest text-[#6B6660]">
                or continue with
              </span>
            </div>
          )}

          {(showGoogle || showGithub) && (
            <div className="mt-6 grid grid-cols-2 gap-3">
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

          <div className="mt-6 text-center">
            <Link
              href="/welcome"
              className="text-xs text-[#6B6660] hover:text-[#A67C52] transition-colors font-[family-name:var(--font-mono)]"
            >
              ← Back to home
            </Link>
          </div>
        </div>

        {/* Terms line (inspiration footer, ToWin-ified; no Vercel copy) */}
        <p className="mt-4 text-center text-[0.75rem] leading-[1.5] text-[#6B6660]">
          By proceeding you agree to ToWin&apos;s{' '}
          <a href="#" className="text-[#888888] hover:text-[#A67C52]">Terms of Service</a>{' '}
          and{' '}
          <a href="#" className="text-[#888888] hover:text-[#A67C52]">Privacy Policy</a>.
        </p>

        {/* Dev credentials hint (only in development) */}
        {process.env.NODE_ENV === 'development' && (
          <div className="mt-6 rounded-2xl bg-[#121212] border border-[#A67C52]/20 p-4">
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

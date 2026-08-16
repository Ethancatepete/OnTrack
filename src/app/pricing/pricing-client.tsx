'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Reveal } from '@/components/ui/reveal';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';

/* ── Shared building blocks (same vocabulary as welcome-client) ─────── */

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3.5 text-[0.6875rem] font-bold uppercase tracking-[0.1em] text-blood">
      {children}
    </div>
  );
}

function SectionHeading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={cn(
        'font-display text-[clamp(1.75rem,4vw,3rem)] leading-[1.06] tracking-[-0.03em] text-bone',
        className
      )}
    >
      {children}
    </h2>
  );
}

function Section({
  children,
  className,
  id
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        'scroll-mt-16 px-[5vw] py-20 md:py-24',
        'border-t border-[var(--border-subtle)]',
        className
      )}
    >
      <div className="mx-auto max-w-[1040px]">{children}</div>
    </section>
  );
}

/* ── Inline SVG icons (no icon dependency, matches welcome) ─────────── */

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('h-[18px] w-[18px] shrink-0', className)}
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CrossIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden="true"
      className={cn('h-[18px] w-[18px] shrink-0', className)}
    >
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

/* ── Pricing data ───────────────────────────────────────────────────── */

type Billing = 'monthly' | 'annual';

const BILLING_OPTIONS = [
  { value: 'monthly' as const, label: 'Monthly' },
  { value: 'annual' as const, label: 'Annual' }
] as const;

type Feature = { text: string; dim?: boolean };

type Plan = {
  id: string;
  name: string;
  tagline: string;
  monthly: number;
  annual: number; // per-month price when billed annually
  annualTotal: number;
  cta: { label: string; href: string; style: 'outline' | 'accent' | 'light' };
  featuresLabel: string;
  features: Feature[];
  featured?: boolean;
};

const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Keep the streak alive',
    monthly: 0,
    annual: 0,
    annualTotal: 0,
    cta: { label: 'Start free', href: '/sign-in', style: 'outline' },
    featuresLabel: 'Included',
    features: [
      { text: 'Streak tracking — GitHub, Codeforces, LeetCode' },
      { text: '1 connector (email)' },
      { text: 'Daily email digest' },
      { text: '7-day history' },
      { text: 'Priority sync', dim: true },
      { text: 'Shared dashboards', dim: true }
    ]
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For people who compound daily',
    monthly: 19,
    annual: 15,
    annualTotal: 180,
    cta: { label: 'Start free trial', href: '/sign-in', style: 'accent' },
    featuresLabel: 'Everything in Free, plus',
    features: [
      { text: 'Unlimited connectors' },
      { text: 'Priority sync every 15 min' },
      { text: 'Attention list — LLM-surfaced what matters' },
      { text: 'GitHub contribution graph sync' },
      { text: '1-year history' },
      { text: 'Shared dashboards', dim: true }
    ],
    featured: true
  },
  {
    id: 'team',
    name: 'Team',
    tagline: 'For squads on a shared streak',
    monthly: 49,
    annual: 39,
    annualTotal: 468,
    cta: { label: 'Contact sales', href: '/sign-in', style: 'light' },
    featuresLabel: 'Everything in Pro, plus',
    features: [
      { text: 'Up to 10 seats' },
      { text: 'Shared dashboards' },
      { text: 'Team streak leaderboards' },
      { text: 'Central billing & admin controls' },
      { text: 'Priority support' }
    ]
  }
];

/* ── Comparison table data ──────────────────────────────────────────── */

type Cell = boolean | string;

type Row = {
  feature: string;
  note?: string;
  values: [Cell, Cell, Cell]; // Free, Pro, Team
};

const COMPARISON: Row[] = [
  {
    feature: 'Connectors',
    note: 'email, calendar, RSS',
    values: ['1', 'Unlimited', 'Unlimited']
  },
  { feature: 'Streak tracking', values: [true, true, true] },
  { feature: 'GitHub contribution graph', values: [true, true, true] },
  {
    feature: 'Attention list',
    note: 'LLM-surfaced important mail',
    values: [false, true, true]
  },
  { feature: 'Priority sync', note: 'every 15 min', values: [false, true, true] },
  { feature: 'Email triage history', values: ['7 days', '1 year', 'Unlimited'] },
  { feature: 'Shared team dashboards', values: [false, false, true] },
  { feature: 'Team streak leaderboards', values: [false, false, true] },
  { feature: 'Central billing & seats', values: [false, false, true] },
  { feature: 'Priority support', values: [false, false, true] }
];

/* ── FAQ data ───────────────────────────────────────────────────────── */

const FAQS = [
  {
    q: 'What counts as a connector?',
    a: 'Each linked data source is one connector — one email account, one calendar, one RSS feed. The Free plan includes a single connector so you can live with the triage loop before paying; Pro removes the cap.'
  },
  {
    q: 'Can I change plans at any time?',
    a: 'Yes. Upgrades apply immediately with the difference prorated; downgrades take effect at the end of the current billing period. No lock-in, no cancellation fee.'
  },
  {
    q: 'What happens to my streaks if I downgrade?',
    a: 'Nothing — streak history is never deleted. Downgrading pauses the extras (extra connectors stop syncing, the attention list goes quiet) but the streak record and graphs stay intact and come back the moment you upgrade again.'
  },
  {
    q: 'Do you read my emails?',
    a: 'A model reads enough of each message to classify it — important, action, newsletter, noise — and nothing else. The classification and the reasoning trail are what land in your dashboard; message bodies are not stored beyond the retention window of your plan, and nothing is used for training.'
  },
  {
    q: 'Is there a free tier?',
    a: 'Yes, Free is permanent, not a trial. One connector, full streak tracking, no card required. Upgrade only when the caps start costing you time.'
  },
  {
    q: 'How does billing work on Team?',
    a: 'Team is billed per seat, monthly or annually. Adding seats mid-cycle prorates them; removing seats frees the slot at the next renewal. Shared dashboards and leaderboards come standard.'
  }
];

/* ── Price display ──────────────────────────────────────────────────── */

/** Cubic ease-out — fast start, gentle settle. */
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Tweens from the currently displayed value to the new one — the pricing
 * toggle's "19 slides down to 15" moment. Distinct from AnimatedNumber,
 * which counts up from zero on mount; that behavior is load-bearing on the
 * welcome page, so this local variant keeps the two use cases separate.
 * The RAF handle is cancelled on cleanup; reduced motion snaps to the value.
 */
function TweenPrice({ value, durationMs = 1000 }: { value: number; durationMs?: number }) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);
  const frameRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const from = displayRef.current;
    if (reducedMotion || from === value) {
      displayRef.current = value;
      setDisplay(value);
      return;
    }

    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const current = from + (value - from) * easeOutCubic(progress);
      displayRef.current = current;
      setDisplay(current);
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      }
    };

    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current !== undefined) cancelAnimationFrame(frameRef.current);
    };
  }, [value, durationMs, reducedMotion]);

  return <span>{Math.round(display)}</span>;
}

function PriceAmount({ plan, billing }: { plan: Plan; billing: Billing }) {
  const amount = billing === 'monthly' ? plan.monthly : plan.annual;
  if (plan.id === 'free') {
    return (
      <span className="font-display text-5xl leading-none tracking-[-0.02em] text-bone">$0</span>
    );
  }
  return (
    <span className="font-display text-5xl leading-none tracking-[-0.02em] text-bone">
      $<TweenPrice value={amount} />
    </span>
  );
}

/* ── Signature: 12-cell streak strip ────────────────────────────────── */

/**
 * The billing toggle's answer to "why annual?" — paying yearly is committing
 * to a 12-month streak. Monthly lights one cell; annual fills the year with
 * a bronze→blood cascade. Pure CSS transition on bg-color with per-cell
 * delays; the global reduced-motion media query neutralises it.
 */
function StreakStrip({ billing }: { billing: Billing }) {
  return (
    <div aria-hidden="true" className="flex items-center gap-1">
      {Array.from({ length: 12 }, (_, i) => {
        const lit = billing === 'annual' || i === 0;
        return (
          <span
            key={i}
            className={cn(
              'h-2.5 w-2.5 rounded-[2px] border border-black/20',
              'transition-colors duration-200',
              lit ? 'bg-bronze' : 'bg-ash/25'
            )}
            style={lit && billing === 'annual' ? { transitionDelay: `${i * 40}ms` } : undefined}
          />
        );
      })}
    </div>
  );
}

/* ── Plan card ──────────────────────────────────────────────────────── */

function PlanCard({ plan, billing }: { plan: Plan; billing: Billing }) {
  return (
    <div
      className={cn(
        'relative flex h-full flex-col rounded-2xl border p-8',
        'transition-[transform,border-color] duration-200',
        plan.featured
          ? 'border-blood/40 bg-gradient-to-b from-blood/[0.05] to-transparent shadow-[0_0_0_1px_rgba(217,51,37,0.10),0_16px_40px_rgba(217,51,37,0.06)] hover:-translate-y-1 hover:border-blood/60 motion-reduce:hover:translate-y-0'
          : 'border-[var(--border-subtle)] bg-surface hover:-translate-y-[3px] hover:border-bronze/40 motion-reduce:hover:translate-y-0'
      )}
    >
      {plan.featured && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-blood px-3.5 py-1 font-mono text-[0.6875rem] font-bold uppercase tracking-[0.06em] text-obsidian">
          Most popular
        </div>
      )}

      <div className="mt-1 mb-1 font-mono text-base tracking-[0.04em] text-bone">{plan.name}</div>
      <div className="mb-7 text-sm text-ash">{plan.tagline}</div>

      {plan.id !== 'free' && billing === 'annual' && (
        <p className="font-mono text-sm text-ash line-through decoration-blood decoration-2">
          ${plan.monthly}/mo
        </p>
      )}

      <div className="mb-2 flex items-baseline gap-2">
        <PriceAmount plan={plan} billing={billing} />
        <span className="text-sm text-ash">/{plan.id === 'team' ? 'seat ' : ''}mo</span>
      </div>

      <p aria-live="polite" className="mb-7 min-h-[1.5em] font-mono text-xs text-bronze">
        {plan.id === 'free'
          ? 'Always free. No card.'
          : billing === 'annual'
            ? `Billed $${plan.annualTotal}/year`
            : 'Billed monthly'}
      </p>

      <Link
        href={plan.cta.href}
        className={cn(
          'mb-8 rounded-lg py-3 text-center text-[0.9375rem] font-semibold transition-colors duration-150',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood',
          plan.cta.style === 'accent' &&
            'bg-blood text-obsidian hover:bg-bone',
          plan.cta.style === 'light' &&
            'bg-bone text-obsidian hover:bg-blood hover:text-obsidian',
          plan.cta.style === 'outline' &&
            'border border-[var(--border-subtle)] text-bone hover:border-bronze/50'
        )}
      >
        {plan.cta.label}
      </Link>

      <div className="mb-6 h-px bg-[var(--border-subtle)]" />

      <div className="mb-3.5 font-mono text-[0.75rem] font-semibold uppercase tracking-[0.04em] text-ash">
        {plan.featuresLabel}
      </div>
      <ul className="flex flex-1 flex-col gap-2.5">
        {plan.features.map((f) => (
          <li
            key={f.text}
            className={cn(
              'flex items-start gap-2.5 text-[0.9375rem]',
              f.dim ? 'text-ash' : 'text-bone'
            )}
          >
            {f.dim ? (
              <CrossIcon className="mt-[3px] text-ash/40" />
            ) : (
              <CheckIcon className="mt-[3px] text-bronze" />
            )}
            <span>{f.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Page ───────────────────────────────────────────────────────────── */

export function PricingClient() {
  const [billing, setBilling] = useState<Billing>('monthly');

  return (
    <div className="min-h-screen overflow-x-hidden bg-obsidian text-bone">
      {/* ── Nav ── */}
      <header className="sticky top-0 z-50 border-b border-[var(--border-subtle)] bg-obsidian/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-[5vw] md:px-6">
          <Link href="/" className="font-display text-2xl tracking-tight">
            TO<span className="text-blood">WIN</span>
          </Link>
          <Link
            href="/sign-in"
            className="rounded-lg bg-bone px-4 py-1.5 text-sm font-medium text-obsidian transition-colors duration-150 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood"
          >
            Enter
          </Link>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative px-[5vw] pb-16 pt-24 text-center md:pb-20 md:pt-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 35% at 50% 0%, rgba(217,51,37,0.09) 0%, transparent 70%)'
          }}
        />
        <div className="relative z-10 mx-auto max-w-[1040px]">
          <Reveal>
            <SectionLabel>Pricing</SectionLabel>
          </Reveal>
          <Reveal delay={1}>
            <h1 className="mb-4 font-display text-[clamp(2.5rem,6vw,4.5rem)] leading-[0.98] tracking-[-0.035em]">
              Simple, honest pricing
            </h1>
          </Reveal>
          <Reveal delay={2}>
            <p className="mx-auto mb-10 max-w-[46ch] text-[1.0625rem] leading-[1.65] text-ash">
              Start free, upgrade when the streak outgrows the inbox. No per-seat
              surprises on Free. Cancel any time.
            </p>
          </Reveal>

          <Reveal delay={3}>
            <div className="flex flex-col items-center gap-3">
              <SegmentedToggle
                options={BILLING_OPTIONS}
                value={billing}
                onChange={setBilling}
                label="Billing period"
              />
              <div className="flex items-center gap-3">
                <StreakStrip billing={billing} />
                <span aria-live="polite" className="font-mono text-xs text-bronze">
                  {billing === 'annual'
                    ? 'A 12-MONTH STREAK — SAVE UP TO 21%'
                    : 'MONTH TO MONTH'}
                </span>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Plan cards: always one horizontal row — narrow viewports
          scroll sideways (snap-aligned) instead of stacking ── */}
      <section className="px-[5vw] pb-20">
        <div className="mx-auto max-w-[1040px] snap-x snap-proximity overflow-x-auto pt-4">
          <div className="grid grid-cols-[repeat(3,minmax(240px,1fr))] gap-5">
            {PLANS.map((plan, i) => (
              <Reveal
                key={plan.id}
                delay={(i + 1) as 1 | 2 | 3}
                className="h-full snap-start"
              >
                <PlanCard plan={plan} billing={billing} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Comparison table ── */}
      <Section>
        <Reveal className="text-center">
          <SectionLabel>Full comparison</SectionLabel>
          <SectionHeading className="mb-12">COMPARE THE PLANS</SectionHeading>
        </Reveal>
        <Reveal delay={1}>
          <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-surface">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th scope="col" className="w-[40%] px-4 py-3.5 text-left font-mono text-[0.75rem] font-bold uppercase tracking-[0.06em] text-ash md:px-5">
                    Feature
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-center font-mono text-[0.75rem] font-bold uppercase tracking-[0.06em] text-ash md:px-5">
                    Free
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-center font-mono text-[0.75rem] font-bold uppercase tracking-[0.06em] text-blood md:px-5">
                    Pro
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-center font-mono text-[0.75rem] font-bold uppercase tracking-[0.06em] text-ash md:px-5">
                    Team
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row) => (
                  <tr key={row.feature} className="border-t border-[var(--border-subtle)]">
                    <th scope="row" className="px-4 py-3.5 text-left text-[0.9375rem] font-normal text-bone md:px-5">
                      {row.feature}
                      {row.note && (
                        <small className="mt-0.5 block text-xs font-normal text-ash">
                          {row.note}
                        </small>
                      )}
                    </th>
                    {row.values.map((v, i) => (
                      <td
                        key={i}
                        className={cn(
                          'px-4 py-3.5 text-center text-[0.875rem] md:px-5',
                          i === 1 && 'bg-blood/[0.03]',
                          typeof v === 'string' ? 'text-bone' : 'text-ash'
                        )}
                      >
                        {typeof v === 'string' ? (
                          v
                        ) : v ? (
                          <CheckIcon className="mx-auto text-bronze" />
                        ) : (
                          <span className="text-ash/30">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
      </Section>

      {/* ── FAQ ── */}
      <Section className="bg-shadow/40">
        <Reveal className="text-center">
          <SectionLabel>Answers</SectionLabel>
           <SectionHeading className="mb-12">COMMON QUESTIONS</SectionHeading>
        </Reveal>
        <div className="mx-auto max-w-[700px]">
          {FAQS.map((faq, i) => (
            <Reveal key={faq.q} delay={(i % 3 + 1) as 1 | 2 | 3}>
              <details className="group border-b border-[var(--border-subtle)]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 [&::-webkit-details-marker]:hidden">
                  <span className="text-base font-semibold text-bone">{faq.q}</span>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    aria-hidden="true"
                    className="h-5 w-5 shrink-0 text-ash transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none"
                  >
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                </summary>
                <p className="pb-5 text-[0.9375rem] leading-[1.7] text-ash">{faq.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* ── Final CTA: bone inversion — brightest moment on a dark page ── */}
      <section className="bg-bone px-[5vw] py-20 text-center md:py-24">
        <div className="mx-auto max-w-[1040px]">
          <Reveal>
            <h2 className="mb-3.5 font-display text-[clamp(1.75rem,4vw,2.875rem)] leading-[1.06] tracking-[-0.03em] text-obsidian">
              Try ToWin free — no card needed
            </h2>
          </Reveal>
          <Reveal delay={1}>
            <p className="mx-auto mb-8 max-w-[46ch] text-[1.0625rem] leading-[1.65] text-obsidian/60">
              Set up in 2 minutes. Your streak starts today, not next Monday.
            </p>
          </Reveal>
          <Reveal delay={2}>
            <Link
              href="/sign-in"
              className="inline-block rounded-lg bg-blood px-8 py-3.5 font-display text-xl tracking-wider text-bone transition-colors duration-150 hover:bg-obsidian focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood"
            >
              START FREE
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-[var(--border-subtle)] px-[5vw] py-10">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center justify-between gap-4">
          <div className="font-display text-base tracking-tight text-ash">
            TO<span className="text-blood/70">WIN</span>
          </div>
          <p className="font-mono text-[0.75rem] text-ash">Built for people who show up every day</p>
        </div>
      </footer>
    </div>
  );
}

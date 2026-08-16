'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Reveal } from '@/components/ui/reveal';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { cn } from '@/lib/utils';

gsap.registerPlugin(ScrollTrigger);

/* ── ora-idiom building blocks ─────────────────────────────────────── */

/** Small uppercase accent label that sits above a heading. */
function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3.5 text-[0.6875rem] font-bold uppercase tracking-[0.1em] text-blood">
      {children}
    </div>
  );
}

/** Fluid display heading — scales with viewport instead of stepping at breakpoints. */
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

/** Section shell: 5vw gutters, 1040px inner column, hairline top rule. */
function Section({
  children,
  className,
  id,
  bordered = true
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  bordered?: boolean;
}) {
  return (
    <section
      id={id}
      className={cn(
        'scroll-mt-16 px-[5vw] py-20 md:py-24',
        bordered && 'border-t border-[var(--border-subtle)]',
        className
      )}
    >
      <div className="mx-auto max-w-[1040px]">{children}</div>
    </section>
  );
}

/* ── Preview content for the two-sided toggle ──────────────────────── */

type PreviewSide = 'coding' | 'email';

type PreviewContent = {
  panelLabel: string;
  rows: Array<{ key: string; value: string }>;
  aside: { label: string; title: string; meta: string };
  stat: { label: string; value: number; caption: string };
};

/**
 * ToWin has two halves — coding-streak tracking and LLM email triage. The
 * toggle lets a visitor see both without leaving the section, which is the
 * point of ora's segmented control: keep both sides of a choice visible.
 */
const PREVIEWS: Record<PreviewSide, PreviewContent> = {
  coding: {
    panelLabel: 'DASHBOARD',
    rows: [
      { key: 'GitHub streak', value: '47 days' },
      { key: 'Codeforces rating', value: '1542' },
      { key: 'LeetCode solved', value: '312' }
    ],
    aside: { label: 'UPCOMING', title: 'Div. 2 Round #951', meta: 'codeforces · in 2d 04h' },
    stat: { label: 'STATS', value: 47, caption: 'DAY STREAK' }
  },
  email: {
    panelLabel: 'INBOX',
    rows: [
      { key: 'Triaged today', value: '38' },
      { key: 'Marked important', value: '6' },
      { key: 'Filtered out', value: '32' }
    ],
    aside: { label: 'FLAGGED', title: 'URGENT: Interview', meta: 'prof@uni.edu · 2h' },
    stat: { label: 'STATS', value: 6, caption: 'NEED ACTION' }
  }
};

const TOGGLE_OPTIONS = [
  { value: 'coding' as const, label: 'Coding' },
  { value: 'email' as const, label: 'Email' }
] as const;

const ROADMAP = [
  { num: '01', title: 'MOBILE APP', desc: 'Native iOS and Android apps with push notifications' },
  { num: '02', title: 'PHONE NOTIFICATIONS', desc: 'SMS alerts when a streak is at risk' },
  { num: '03', title: 'TEAM CHALLENGES', desc: 'Compete with friends on shared leaderboards' },
  { num: '04', title: 'CUSTOM INTEGRATIONS', desc: 'API access for custom data sources' }
] as const;

/* ── Page ──────────────────────────────────────────────────────────── */

export function WelcomeClient() {
  const heroRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const slashRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const roadmapRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [side, setSide] = useState<PreviewSide>('coding');
  const preview = PREVIEWS[side];

  // Hero glitch animation
  useEffect(() => {
    if (!titleRef.current || !slashRef.current || !heroRef.current) return;

    const title = titleRef.current;
    const slash = slashRef.current;
    const hero = heroRef.current;

    // Respect reduced-motion: hide the slash, skip glitch/scroll animations.
    // Without GSAP positioning it off-screen the slash would render as a
    // static red bar across the hero, so it has to be hidden explicitly.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      slash.style.display = 'none';
      return;
    }

    // Fragment title on scroll
    gsap.to(title, {
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: 1,
        onUpdate: (self) => {
          const progress = self.progress;
          if (progress > 0.3) {
            const intensity = (progress - 0.3) * 10;
            title.style.transform = `translateX(${Math.random() * intensity * 2 - intensity}px)`;
            title.style.opacity = String(1 - progress * 0.8);
          }
        }
      }
    });

    // Diagonal slash
    gsap.fromTo(
      slash,
      { x: '-100%', y: '100%' },
      {
        scrollTrigger: {
          trigger: hero,
          start: 'top top',
          end: 'bottom top',
          scrub: 1
        },
        x: '100%',
        y: '-100%',
        ease: 'none'
      }
    );

    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);

  // Heatmap canvas animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cellSize = 12;
    const cellGap = 3;
    const cols = 52;
    const rows = 7;

    canvas.width = cols * (cellSize + cellGap);
    canvas.height = rows * (cellSize + cellGap);

    // Illustrative activity data for the marketing preview.
    const activity: number[][] = [];
    for (let row = 0; row < rows; row++) {
      activity[row] = [];
      for (let col = 0; col < cols; col++) {
        activity[row][col] = Math.random() > 0.3 ? Math.floor(Math.random() * 4) : 0;
      }
    }

    const colors = ['#1A1A1A', '#6B6660', '#A67C52', '#D93325'];

    // Respect reduced-motion: draw one static frame, no pulse loop
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          ctx.fillStyle = colors[activity[row][col]];
          ctx.fillRect(col * (cellSize + cellGap), row * (cellSize + cellGap), cellSize, cellSize);
        }
      }
      return;
    }

    let pulseCol = 0;
    let frame = 0;
    let rafId: number;

    function draw() {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const level = activity[row][col];
          const x = col * (cellSize + cellGap);
          const y = row * (cellSize + cellGap);

          // Pulse effect on current column
          const isPulse = col === pulseCol && frame % 30 < 15;
          ctx.fillStyle = isPulse ? '#D93325' : colors[level];
          ctx.fillRect(x, y, cellSize, cellSize);
        }
      }

      frame++;
      if (frame % 60 === 0) pulseCol = (pulseCol + 1) % cols;
      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  // Roadmap timeline observer
  useEffect(() => {
    // Reduced motion: reveal all lines immediately, no transition
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      roadmapRefs.current.forEach((ref) => {
        const line = ref?.querySelector('.timeline-line') as HTMLElement | null;
        if (line) {
          line.style.transition = 'none';
          line.style.strokeDashoffset = '0';
        }
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const line = entry.target.querySelector('.timeline-line') as HTMLElement;
            if (line) {
              line.style.strokeDashoffset = '0';
            }
          }
        });
      },
      { threshold: 0.5 }
    );

    roadmapRefs.current.forEach((ref) => {
      if (ref) observer.observe(ref);
    });

    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden bg-obsidian text-bone">
      {/* ── Nav: translucent, blurred, hairline rule ── */}
      <header className="sticky top-0 z-50 border-b border-[var(--border-subtle)] bg-obsidian/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-[5vw] md:px-6">
          <div className="font-display text-2xl tracking-tight">
            TO<span className="text-blood">WIN</span>
          </div>
          <div className="flex items-center gap-6">
            <Link
              href="/pricing"
              className="text-sm text-bone/60 transition-colors duration-150 hover:text-bone"
            >
              Pricing
            </Link>
            <Link
              href="/sign-in"
              className="rounded-lg bg-bone px-4 py-1.5 text-sm font-medium text-obsidian transition-colors duration-150 hover:bg-white"
            >
              Enter
            </Link>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section
        ref={heroRef}
        className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden px-[5vw] py-20"
      >
        {/* ambient glow behind the headline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 35% at 50% 0%, rgba(217,51,37,0.09) 0%, transparent 70%)'
          }}
        />
        <div
          ref={slashRef}
          aria-hidden="true"
          className="absolute left-0 top-1/2 h-px w-[200%] rotate-[-45deg] bg-blood/70"
          style={{ transformOrigin: 'center' }}
        />

        <div className="relative z-10 mx-auto max-w-[1040px] text-center">
          <Reveal>
            <SectionLabel>Streaks · Triage · Focus</SectionLabel>
          </Reveal>

          <Reveal delay={1}>
            <h1
              ref={titleRef}
              className="mb-6 font-display text-[clamp(3rem,9vw,7rem)] leading-[0.95] tracking-[-0.035em]"
            >
              WIN THE
              <br />
              LONG GAME
            </h1>
          </Reveal>

          <Reveal delay={2}>
            <p className="mx-auto mb-10 max-w-[46ch] text-[1.0625rem] leading-[1.65] text-ash">
              Track your coding streaks across GitHub, Codeforces and LeetCode — and let an LLM
              keep the noise out of your inbox. One dashboard for the work that compounds.
            </p>
          </Reveal>

          {/* terminal card — ora surface treatment, mono contents */}
          <Reveal delay={3}>
            <div className="mx-auto mb-10 max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-surface text-left shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
              <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-blood/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-bronze/60" />
                <span className="h-2.5 w-2.5 rounded-full bg-ash/50" />
                <span className="ml-2 font-mono text-[0.6875rem] tracking-[0.06em] text-ash">
                  towin — streaks
                </span>
              </div>
              <div className="p-5 font-mono text-sm">
                <div className="text-bronze">
                  $ ./track-streaks --platforms github,codeforces,leetcode
                </div>
                <div className="mt-3 space-y-1 text-bone">
                  <div>
                    <span className="text-success">✓</span> GitHub: 47-day streak
                  </div>
                  <div>
                    <span className="text-success">✓</span> Codeforces: rating 1542
                  </div>
                  <div>
                    <span className="text-success">✓</span> LeetCode: 312 problems solved
                  </div>
                </div>
                <div className="mt-2 text-blood motion-safe:animate-pulse">▊</div>
              </div>
            </div>
          </Reveal>

          <Reveal delay={4}>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/sign-in"
                className="rounded-lg bg-blood px-7 py-3 font-display text-xl tracking-wider text-obsidian transition-colors duration-150 hover:bg-bone"
              >
                ENTER
              </Link>
              <a
                href="#preview"
                className="rounded-lg border border-[var(--border-subtle)] px-7 py-3 text-[0.9375rem] font-medium text-bone transition-colors duration-150 hover:border-bronze/50"
              >
                See it in action
              </a>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Live heatmap ── */}
      <Section>
        <Reveal className="text-center">
          <SectionLabel>Every day counts</SectionLabel>
          <SectionHeading className="mb-3">LIVE STREAK TRACKING</SectionHeading>
          <p className="mx-auto mb-12 max-w-[46ch] text-[0.9375rem] leading-[1.65] text-ash">
            A year of activity at a glance, synced from every platform you connect.
          </p>
        </Reveal>

        <Reveal delay={1}>
          <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-surface p-6 md:p-8">
            <div className="flex justify-center">
              <canvas ref={canvasRef} className="max-w-full" />
            </div>
          </div>
        </Reveal>
      </Section>

      {/* ── Preview grid with the two-sided toggle ── */}
      <Section id="preview">
        <Reveal className="text-center">
          <SectionLabel>Two halves, one dashboard</SectionLabel>
          <SectionHeading className="mb-6">SEE IT IN ACTION</SectionHeading>
          <div className="mb-12 flex justify-center">
            <SegmentedToggle
              options={TOGGLE_OPTIONS}
              value={side}
              onChange={setSide}
              label="Choose which side of ToWin to preview"
            />
          </div>
        </Reveal>

        <Reveal delay={1}>
          {/* Asymmetric 4:1 split on desktop (main spans both rows), stacked on
              mobile. Expressed with span utilities rather than an arbitrary
              grid-template-areas value so Tailwind reliably generates it. */}
          <div className="grid gap-5 md:grid-cols-5 md:grid-rows-2">
            {/* main panel — featured treatment */}
            <div
              className="rounded-2xl border border-blood/30 p-6 transition-[transform,border-color] duration-200 hover:-translate-y-[3px] hover:border-blood/50 motion-reduce:hover:translate-y-0 md:col-span-4 md:row-span-2"
              style={{
                background: 'linear-gradient(160deg, rgba(217,51,37,0.05) 0%, transparent 60%)',
                boxShadow: '0 0 0 1px rgba(217,51,37,0.12), 0 16px 40px rgba(217,51,37,0.06)'
              }}
            >
              <div className="mb-4 font-mono text-[0.6875rem] tracking-[0.08em] text-bronze">
                {preview.panelLabel}
              </div>
              <div className="space-y-3 text-sm">
                {preview.rows.map((row, i) => (
                  <div
                    key={row.key}
                    className={cn(
                      'flex items-center justify-between pb-2.5',
                      i < preview.rows.length - 1 && 'border-b border-[var(--border-subtle)]'
                    )}
                  >
                    <span className="text-ash">{row.key}</span>
                    <span className="font-mono text-bone">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* aside panel */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-surface p-6 transition-[transform,border-color] duration-200 hover:-translate-y-[3px] hover:border-bronze/40 motion-reduce:hover:translate-y-0">
              <div className="mb-4 font-mono text-[0.6875rem] tracking-[0.08em] text-bronze">
                {preview.aside.label}
              </div>
              <div className="truncate text-sm text-bone">{preview.aside.title}</div>
              <div className="mt-1 text-[0.75rem] text-ash">{preview.aside.meta}</div>
            </div>

            {/* stat panel */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-surface p-6 transition-[transform,border-color] duration-200 hover:-translate-y-[3px] hover:border-bronze/40 motion-reduce:hover:translate-y-0">
              <div className="mb-4 font-mono text-[0.6875rem] tracking-[0.08em] text-bronze">
                {preview.stat.label}
              </div>
              <div className="font-display text-5xl leading-none text-blood">
                <AnimatedNumber value={preview.stat.value} />
              </div>
              <div className="mt-1 text-[0.6875rem] tracking-[0.06em] text-ash">
                {preview.stat.caption}
              </div>
            </div>
          </div>
        </Reveal>
      </Section>

      {/* ── Roadmap ── */}
      <Section>
        <Reveal className="text-center">
          <SectionLabel>What&apos;s next</SectionLabel>
          <SectionHeading className="mb-12">ROADMAP</SectionHeading>
        </Reveal>

        <div className="mx-auto max-w-[760px] space-y-12">
          {ROADMAP.map((item, i) => (
            <div
              key={item.num}
              ref={(el) => {
                roadmapRefs.current[i] = el;
              }}
              className="relative flex items-start gap-6 md:gap-8"
            >
              {i > 0 && (
                <svg className="absolute -top-12 left-8 h-12 w-px" style={{ overflow: 'visible' }}>
                  <line
                    className="timeline-line"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="48"
                    stroke="#A67C52"
                    strokeWidth="1"
                    strokeDasharray="48"
                    strokeDashoffset="48"
                    style={{ transition: 'stroke-dashoffset 0.5s ease-out' }}
                  />
                </svg>
              )}
              <div className="w-16 shrink-0 font-display text-[clamp(3rem,6vw,4.5rem)] leading-none text-blood">
                {item.num}
              </div>
              <div className="pt-2">
                <h3 className="mb-2 font-mono text-base tracking-[0.04em] text-bone md:text-lg">
                  {item.title}
                </h3>
                <p className="text-[0.9375rem] leading-[1.65] text-ash">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ── Footer ── */}
      <footer className="border-t border-[var(--border-subtle)] px-[5vw] py-10">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center justify-between gap-4">
          <div className="font-display text-base tracking-tight text-ash">
            TO<span className="text-blood/70">WIN</span>
          </div>
          <p className="font-mono text-[0.75rem] text-ash">
            Built for people who show up every day
          </p>
        </div>
      </footer>
    </div>
  );
}

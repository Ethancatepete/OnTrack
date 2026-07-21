'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function WelcomeClient() {
  const heroRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const slashRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const roadmapRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Hero glitch animation
  useEffect(() => {
    if (!titleRef.current || !slashRef.current || !heroRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      slashRef.current.style.display = 'none';
      return;
    }

    const title = titleRef.current;
    const slash = slashRef.current;
    const hero = heroRef.current;

    // Respect reduced-motion: hide the slash, skip glitch/scroll animations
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

    // Generate random activity data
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
    <div className="min-h-screen bg-[#0A0A0A] text-[#F5F1E8] overflow-x-hidden">
      {/* Header */}
      <header className="border-b border-[#1A1A1A] fixed top-0 w-full bg-[#0A0A0A] z-50">
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between">
          <div className="font-[family-name:var(--font-bebas)] text-2xl tracking-wider">TOWIN</div>
          <Link
            href="/sign-in"
            className="text-sm text-[#A67C52] hover:text-[#F5F1E8] transition-colors font-[family-name:var(--font-mono)]"
          >
            Enter
          </Link>
        </div>
      </header>

      {/* Hero with glitch effect */}
      <section ref={heroRef} className="relative min-h-screen flex items-center justify-center overflow-hidden pt-20">
        <div
          ref={slashRef}
          className="absolute w-[200%] h-1 bg-[#D93325] transform rotate-[-45deg] top-1/2 left-0"
          style={{ transformOrigin: 'center' }}
        />
        <div className="relative z-10 text-center px-6">
          <h1
            ref={titleRef}
            className="font-[family-name:var(--font-bebas)] text-7xl md:text-9xl leading-none tracking-tight mb-8"
          >
            WIN THE<br />LONG GAME
          </h1>
          <div className="font-[family-name:var(--font-mono)] text-sm text-[#6B6660] mb-8 max-w-2xl mx-auto">
            <div className="bg-[#1A1A1A] border border-[#A67C52]/30 p-4 text-left">
              <div className="text-[#A67C52]">$ ./track-streaks --platforms github,codeforces,leetcode</div>
              <div className="text-[#F5F1E8] mt-2">✓ GitHub: 47-day streak</div>
              <div className="text-[#F5F1E8]">✓ Codeforces: rating 1542</div>
              <div className="text-[#F5F1E8]">✓ LeetCode: 312 problems solved</div>
              <div className="text-[#D93325] motion-safe:animate-pulse">▊</div>
            </div>
          </div>
          <Link
            href="/sign-in"
            className="inline-block bg-[#D93325] text-[#0A0A0A] px-8 py-3 font-[family-name:var(--font-bebas)] text-xl tracking-wider hover:bg-[#F5F1E8] transition-colors"
          >
            ENTER
          </Link>
        </div>
      </section>

      {/* Live heatmap */}
      <section className="border-t border-[#1A1A1A] py-20">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-[family-name:var(--font-bebas)] text-4xl md:text-5xl tracking-tight mb-12 text-center">
            LIVE STREAK TRACKING
          </h2>
          <div className="flex justify-center">
            <canvas ref={canvasRef} className="max-w-full" />
          </div>
        </div>
      </section>

      {/* Asymmetric preview grid */}
      <section className="border-t border-[#1A1A1A] py-20">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-[family-name:var(--font-bebas)] text-4xl md:text-5xl tracking-tight mb-12 text-center">
            SEE IT IN ACTION
          </h2>
          <div
            className="grid gap-6"
            style={{
              gridTemplateAreas: `
                "dashboard dashboard inbox"
                "dashboard dashboard stats"
              `,
              gridTemplateColumns: '2fr 2fr 1fr',
              gridTemplateRows: 'auto auto'
            }}
          >
            <div
              className="bg-[#1A1A1A] p-6 border border-[#A67C52]/20 hover:translate-x-[-8px] hover:translate-y-[-8px] hover:shadow-[8px_8px_0px_#D93325] transition-all duration-100 cursor-pointer"
              style={{ gridArea: 'dashboard' }}
            >
              <div className="text-xs text-[#A67C52] mb-3 font-[family-name:var(--font-mono)]">DASHBOARD</div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between items-center border-b border-[#1A1A1A] pb-2">
                  <span className="text-[#6B6660]">GitHub streak</span>
                  <span className="font-[family-name:var(--font-mono)] text-[#F5F1E8]">47 days</span>
                </div>
                <div className="flex justify-between items-center border-b border-[#1A1A1A] pb-2">
                  <span className="text-[#6B6660]">Codeforces rating</span>
                  <span className="font-[family-name:var(--font-mono)] text-[#F5F1E8]">1542</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#6B6660]">LeetCode AC</span>
                  <span className="font-[family-name:var(--font-mono)] text-[#F5F1E8]">312</span>
                </div>
              </div>
            </div>

            <div
              className="bg-[#1A1A1A] p-6 border border-[#A67C52]/20 hover:translate-x-[-8px] hover:translate-y-[-8px] hover:shadow-[8px_8px_0px_#D93325] transition-all duration-100 cursor-pointer"
              style={{ gridArea: 'inbox' }}
            >
              <div className="text-xs text-[#A67C52] mb-3 font-[family-name:var(--font-mono)]">INBOX</div>
              <div className="space-y-2 text-xs">
                <div className="text-[#F5F1E8] truncate">URGENT: Interview</div>
                <div className="text-[#6B6660] text-[10px]">prof@uni.edu · 2h</div>
              </div>
            </div>

            <div
              className="bg-[#1A1A1A] p-6 border border-[#A67C52]/20 hover:translate-x-[-8px] hover:translate-y-[-8px] hover:shadow-[8px_8px_0px_#D93325] transition-all duration-100 cursor-pointer"
              style={{ gridArea: 'stats' }}
            >
              <div className="text-xs text-[#A67C52] mb-3 font-[family-name:var(--font-mono)]">STATS</div>
              <div className="font-[family-name:var(--font-bebas)] text-4xl text-[#D93325]">47</div>
              <div className="text-[10px] text-[#6B6660]">DAY STREAK</div>
            </div>
          </div>
        </div>
      </section>

      {/* Roadmap timeline */}
      <section className="border-t border-[#1A1A1A] py-20">
        <div className="mx-auto max-w-4xl px-6">
          <h2 className="font-[family-name:var(--font-bebas)] text-4xl md:text-5xl tracking-tight mb-12 text-center">
            ROADMAP
          </h2>
          <div className="space-y-12">
            {[
              { num: '01', title: 'MOBILE APP', desc: 'Native iOS and Android apps with push notifications' },
              { num: '02', title: 'PHONE NOTIFICATIONS', desc: 'SMS alerts when streak is at risk' },
              { num: '03', title: 'TEAM CHALLENGES', desc: 'Compete with friends on shared leaderboards' },
              { num: '04', title: 'CUSTOM INTEGRATIONS', desc: 'API access for custom data sources' }
            ].map((item, i) => (
              <div
                key={item.num}
                ref={(el) => { roadmapRefs.current[i] = el; }}
                className="flex gap-8 items-start relative"
              >
                {i > 0 && (
                  <svg className="absolute left-8 -top-12 w-px h-12" style={{ overflow: 'visible' }}>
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
                <div className="font-[family-name:var(--font-bebas)] text-7xl text-[#D93325] shrink-0 w-16 leading-none">
                  {item.num}
                </div>
                <div className="pt-4">
                  <h3 className="font-[family-name:var(--font-mono)] text-lg tracking-wide mb-2">{item.title}</h3>
                  <p className="text-[#6B6660] text-sm font-[family-name:var(--font-inter)]">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#1A1A1A] mt-20">
        <div className="mx-auto max-w-6xl px-6 py-8 text-center text-xs text-[#6B6660] font-[family-name:var(--font-mono)]">
          TOWIN · Built for people who show up every day
        </div>
      </footer>
    </div>
  );
}

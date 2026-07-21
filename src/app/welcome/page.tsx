import Link from 'next/link';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function WelcomePage() {
  const session = await auth();
  if (session?.user) redirect('/');

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F5F1E8]">
      {/* Header */}
      <header className="border-b border-[#1A1A1A]">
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

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 py-20 md:py-32">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          {/* Lion SVG */}
          <div className="order-2 md:order-1">
            <svg
              viewBox="0 0 400 400"
              className="w-full max-w-md mx-auto"
              aria-label="Geometric lion illustration"
            >
              {/* Mane - layered triangles */}
              <polygon points="200,80 160,140 120,120" fill="#D93325" opacity="0.9" />
              <polygon points="200,80 240,140 280,120" fill="#D93325" opacity="0.9" />
              <polygon points="120,120 100,180 140,200" fill="#A67C52" opacity="0.8" />
              <polygon points="280,120 300,180 260,200" fill="#A67C52" opacity="0.8" />
              <polygon points="140,200 120,260 160,280" fill="#D93325" opacity="0.7" />
              <polygon points="260,200 280,260 240,280" fill="#D93325" opacity="0.7" />
              <polygon points="160,280 180,320 220,320" fill="#A67C52" opacity="0.6" />
              <polygon points="240,280 220,320 180,320" fill="#A67C52" opacity="0.6" />

              {/* Face - angular planes */}
              <polygon points="200,140 170,180 200,220" fill="#F5F1E8" />
              <polygon points="200,140 230,180 200,220" fill="#E8E0D0" />
              <polygon points="170,180 160,220 180,240" fill="#D0C8B8" />
              <polygon points="230,180 240,220 220,240" fill="#D0C8B8" />

              {/* Eyes - fierce */}
              <polygon points="180,190 190,195 180,200" fill="#0A0A0A" />
              <polygon points="220,190 210,195 220,200" fill="#0A0A0A" />

              {/* Nose */}
              <polygon points="200,220 190,235 210,235" fill="#6B6660" />

              {/* Jaw */}
              <polygon points="180,240 200,260 220,240 200,280" fill="#C0B8A8" />
            </svg>
          </div>

          {/* Copy */}
          <div className="order-1 md:order-2">
            <h1 className="font-[family-name:var(--font-bebas)] text-6xl md:text-8xl leading-none tracking-tight mb-6">
              WIN THE<br />LONG GAME
            </h1>
            <p className="text-lg text-[#6B6660] mb-4 font-[family-name:var(--font-inter)]">
              Track coding streaks across GitHub, Codeforces, and LeetCode.
              Triage important email with AI.
              Stay consistent. Stay dangerous.
            </p>
            <p className="text-sm text-[#A67C52] mb-8 font-[family-name:var(--font-mono)]">
              For people who treat discipline like a competitive sport.
            </p>
            <Link
              href="/sign-in"
              className="inline-block bg-[#D93325] text-[#0A0A0A] px-8 py-3 font-[family-name:var(--font-bebas)] text-xl tracking-wider hover:bg-[#F5F1E8] transition-colors"
            >
              ENTER
            </Link>
          </div>
        </div>
      </section>

      {/* Preview */}
      <section className="border-t border-[#1A1A1A] bg-[#0A0A0A]">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="font-[family-name:var(--font-bebas)] text-4xl md:text-5xl tracking-tight mb-12 text-center">
            SEE IT IN ACTION
          </h2>
          <div className="grid md:grid-cols-2 gap-8">
            {/* Dashboard preview */}
            <div className="bg-[#1A1A1A] p-6 border border-[#A67C52]/20">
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
                <div className="flex justify-between items-center border-b border-[#1A1A1A] pb-2">
                  <span className="text-[#6B6660]">LeetCode AC</span>
                  <span className="font-[family-name:var(--font-mono)] text-[#F5F1E8]">312</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#6B6660]">Attention items</span>
                  <span className="font-[family-name:var(--font-mono)] text-[#D93325]">3</span>
                </div>
              </div>
            </div>

            {/* Inbox preview */}
            <div className="bg-[#1A1A1A] p-6 border border-[#A67C52]/20">
              <div className="text-xs text-[#A67C52] mb-3 font-[family-name:var(--font-mono)]">INBOX</div>
              <div className="space-y-3 text-sm">
                <div className="border-b border-[#1A1A1A] pb-2">
                  <div className="text-[#F5F1E8] truncate">URGENT: Interview tomorrow</div>
                  <div className="text-xs text-[#6B6660]">prof@university.edu · 2h ago</div>
                </div>
                <div className="border-b border-[#1A1A1A] pb-2">
                  <div className="text-[#F5F1E8] truncate">Invoice due - action required</div>
                  <div className="text-xs text-[#6B6660]">billing@service.com · 5h ago</div>
                </div>
                <div>
                  <div className="text-[#F5F1E8] truncate">Meeting with advisor</div>
                  <div className="text-xs text-[#6B6660]">advisor@university.edu · 1d ago</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Roadmap */}
      <section className="border-t border-[#1A1A1A]">
        <div className="mx-auto max-w-4xl px-6 py-20">
          <h2 className="font-[family-name:var(--font-bebas)] text-4xl md:text-5xl tracking-tight mb-12 text-center">
            ROADMAP
          </h2>
          <div className="space-y-8">
            <div className="flex gap-6 items-start">
              <div className="font-[family-name:var(--font-mono)] text-[#D93325] text-lg shrink-0 w-12">01</div>
              <div>
                <h3 className="font-[family-name:var(--font-bebas)] text-2xl tracking-wide mb-2">MOBILE APP</h3>
                <p className="text-[#6B6660] text-sm font-[family-name:var(--font-inter)]">
                  Native iOS and Android apps. Check streaks on the go, get push notifications when
                  a streak is at risk, acknowledge emails from your phone.
                </p>
              </div>
            </div>

            <div className="flex gap-6 items-start">
              <div className="font-[family-name:var(--font-mono)] text-[#D93325] text-lg shrink-0 w-12">02</div>
              <div>
                <h3 className="font-[family-name:var(--font-bebas)] text-2xl tracking-wide mb-2">PHONE NOTIFICATIONS</h3>
                <p className="text-[#6B6660] text-sm font-[family-name:var(--font-inter)]">
                  SMS and push alerts when you&apos;re about to break a streak. Configurable urgency levels —
                  from gentle reminder to full alarm.
                </p>
              </div>
            </div>

            <div className="flex gap-6 items-start">
              <div className="font-[family-name:var(--font-mono)] text-[#D93325] text-lg shrink-0 w-12">03</div>
              <div>
                <h3 className="font-[family-name:var(--font-bebas)] text-2xl tracking-wide mb-2">TEAM CHALLENGES</h3>
                <p className="text-[#6B6660] text-sm font-[family-name:var(--font-inter)]">
                  Compete with friends or classmates. Shared leaderboards, weekly challenges,
                  team streaks. Losers buy coffee.
                </p>
              </div>
            </div>

            <div className="flex gap-6 items-start">
              <div className="font-[family-name:var(--font-mono)] text-[#A67C52] text-lg shrink-0 w-12">04</div>
              <div>
                <h3 className="font-[family-name:var(--font-bebas)] text-2xl tracking-wide mb-2 text-[#6B6660]">CUSTOM INTEGRATIONS</h3>
                <p className="text-[#6B6660] text-sm font-[family-name:var(--font-inter)]">
                  API access for custom data sources. Track anything — gym sessions, language learning,
                  reading habits. If you can measure it, you can streak it.
                </p>
              </div>
            </div>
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

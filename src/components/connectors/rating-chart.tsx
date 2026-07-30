'use client';

import { useEffect, useState } from 'react';

type RatingPoint = {
  contestId: number;
  contestName: string;
  timestamp: number;
  oldRating: number;
  newRating: number;
  rank: number;
  delta: number;
};

type Stats = {
  currentRating: number | null;
  maxRating: number | null;
  rank: string | null;
  contestCount: number;
  ratingUps: number;
  ratingDowns: number;
  bestRank: number | null;
  solvedTotal: number;
  solvedByRatingBucket: Record<string, number>;
  acStreak: number;
  longestAcStreak: number;
};

type Response = {
  handle: string;
  userInfo: { handle: string; organization?: string; country?: string; contribution: number };
  points: RatingPoint[];
  stats: Stats;
};

type Status = 'idle' | 'loading' | 'loaded' | 'error';

// Codeforces rank tiers (lower bound inclusive, upper bound exclusive).
// Colors match the official chart. The line segment between two contests takes
// the color of the *destination* tier (where you landed after the contest).
const RANK_TIERS = [
  { name: 'Newbie', lo: 0, hi: 1200, color: '#9aa0a6', band: '#c8c8c8' },
  { name: 'Pupil', lo: 1200, hi: 1400, color: '#00a00a', band: '#c6e8c6' },
  { name: 'Specialist', lo: 1400, hi: 1600, color: '#00a0c3', band: '#b8e4f0' },
  { name: 'Expert', lo: 1600, hi: 1900, color: '#0a0a9a', band: '#c8c4ec' },
  { name: 'Candidate Master', lo: 1900, hi: 2100, color: '#aa00aa', band: '#e4c0e4' },
  { name: 'Master', lo: 2100, hi: 2400, color: '#ff8c00', band: '#ffd8a8' },
  { name: 'Grandmaster', lo: 2400, hi: 4000, color: '#ff0000', band: '#ffb8b8' }
];

function tierForRating(r: number): typeof RANK_TIERS[number] {
  for (const t of RANK_TIERS) {
    if (r >= t.lo && r < t.hi) return t;
  }
  return RANK_TIERS[RANK_TIERS.length - 1];
}

function rankColor(rank?: string | null): string {
  if (!rank) return '#475569';
  const r = rank.toLowerCase();
  if (r === 'legendary grandmaster' || r === 'international grandmaster') return '#ff0000';
  if (r === 'grandmaster') return '#ff0000';
  if (r === 'international master' || r === 'master') return '#ff8c00';
  if (r === 'candidate master') return '#aa00aa';
  if (r === 'expert') return '#0a0a9a';
  if (r === 'specialist') return '#00a0c3';
  if (r === 'pupil') return '#00a00a';
  if (r === 'newbie') return '#9aa0a6';
  return '#475569';
}

// Fixed y-axis: 0 to 3200 covers Newbie through Legendary Grandmaster so all
// rank bands are always visible, even if the user is rated 1200.
const Y_MIN = 0;
const Y_MAX = 3200;

function buildChart(points: RatingPoint[]): {
  segments: Array<{ x1: number; y1: number; x2: number; y2: number; color: string }>;
  bands: Array<{ y: number; h: number; fill: string; label: string; labelY: number }>;
  gridlines: Array<{ y: number; label: number }>;
  monthLabels: Array<{ x: number; text: string }>;
  dots: Array<{
    x: number;
    y: number;
    r: number;
    color: string;
    contestId: number;
    contestName: string;
    date: string;
    oldRating: number;
    newRating: number;
    delta: number;
  }>;
  width: number;
  height: number;
} {
  const width = 760;
  const height = 320;
  const padL = 44;
  const padR = 16;
  const padT = 14;
  const padB = 36;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  if (points.length === 0) {
    return { segments: [], bands: [], gridlines: [], monthLabels: [], dots: [], width, height };
  }
  const span = Y_MAX - Y_MIN;
  const firstT = points[0].timestamp * 1000;
  const lastT = points[points.length - 1].timestamp * 1000;
  const tSpan = Math.max(lastT - firstT, 1);
  const xForT = (t: number) => padL + ((t - firstT) / tSpan) * innerW;
  const yFor = (r: number) => padT + innerH - ((r - Y_MIN) / span) * innerH;

  const segments = [];
  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    segments.push({
      x1: xForT(p0.timestamp * 1000),
      y1: yFor(p0.newRating),
      x2: xForT(p1.timestamp * 1000),
      y2: yFor(p1.newRating),
      color: tierForRating(p1.newRating).color
    });
  }

  const bands = [];
  for (const t of RANK_TIERS) {
    const bandLo = Math.max(t.lo, Y_MIN);
    const bandHi = Math.min(t.hi, Y_MAX);
    if (bandHi <= bandLo) continue;
    const y = yFor(bandHi);
    const h = yFor(bandLo) - yFor(bandHi);
    bands.push({ y, h, fill: t.band, label: t.name, labelY: y + h / 2 + 3 });
  }

  const gridlines = [];
  for (let r = Y_MIN; r <= Y_MAX; r += 200) {
    gridlines.push({ y: yFor(r), label: r });
  }

  const monthLabels: Array<{ x: number; text: string }> = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const startD = new Date(firstT);
  let cursor = new Date(Date.UTC(startD.getUTCFullYear(), startD.getUTCMonth(), 1));
  const endD = new Date(lastT);
  const endCursor = new Date(Date.UTC(endD.getUTCFullYear(), endD.getUTCMonth(), 1));
  let lastYear: number | null = null;
  while (cursor <= endCursor) {
    const x = xForT(cursor.getTime());
    const yLabel = monthNames[cursor.getUTCMonth()];
    const yr = cursor.getUTCFullYear();
    const text = lastYear === null || yr !== lastYear ? `${yLabel} ${yr}` : yLabel;
    monthLabels.push({ x, text });
    lastYear = yr;
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  // Per-contest dots with tooltip data.
  const dots = points.map((p) => ({
    x: xForT(p.timestamp * 1000),
    y: yFor(p.newRating),
    r: 2.5,
    color: tierForRating(p.newRating).color,
    contestId: p.contestId,
    contestName: p.contestName,
    date: new Date(p.timestamp * 1000).toISOString().slice(0, 10),
    oldRating: p.oldRating,
    newRating: p.newRating,
    delta: p.delta
  }));

  return { segments, bands, gridlines, monthLabels, dots, width, height };
}

export function RatingChart() {
  const [status, setStatus] = useState<Status>('idle');
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setStatus('loading');
      try {
        const r = await fetch('/api/connectors/codeforces/rating');
        if (r.status === 404) {
          if (!cancelled) setStatus('loaded');
          return;
        }
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? 'Fetch failed');
        if (!cancelled) {
          setData(body as Response);
          setStatus('loaded');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unknown error');
          setStatus('error');
        }
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  if (status === 'loading' || status === 'idle') {
    return <p className="text-sm text-ash">Loading Codeforces rating…</p>;
  }
  if (status === 'error') {
    return <p role="alert" className="text-sm text-danger">{error ?? 'Failed to load'}</p>;
  }
  if (!data) {
    return <p className="text-sm text-ash">Save your Codeforces handle above to see the rating chart.</p>;
  }

  const { points, stats, userInfo, handle } = data;
  const chart = buildChart(points);
  const buckets = Object.entries(stats.solvedByRatingBucket).sort(([a], [b]) => {
    const aNum = Number.parseInt(a, 10);
    const bNum = Number.parseInt(b, 10);
    if (Number.isNaN(aNum)) return 1;
    if (Number.isNaN(bNum)) return -1;
    return aNum - bNum;
  });
  const maxBucketCount = Math.max(1, ...buckets.map(([, c]) => c));

  return (
    <section aria-label="Codeforces rating" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        <span className="font-medium" style={{ color: rankColor(stats.rank) }}>
          {handle} — {stats.currentRating ?? 'unrated'} ({stats.rank ?? 'unrated'})
        </span>
        <span className="text-ash">Max: <strong className="text-bone">{stats.maxRating ?? '—'}</strong></span>
        <span className="text-ash">Contests: <strong className="text-bone">{stats.contestCount}</strong></span>
        <span className="text-ash">Best rank: <strong className="text-bone">{stats.bestRank ?? '—'}</strong></span>
        {userInfo.organization ? <span className="text-ash">{userInfo.organization}</span> : null}
      </div>

      {points.length === 0 ? (
        <p className="text-sm text-ash">No rated contests yet.</p>
      ) : (
        // The rank-tier bands are the defining feature of the real Codeforces
        // rating chart and only read correctly against a light ground, so the
        // chart sits on its own pale panel — a deliberate inset rather than an
        // un-themed leftover.
        <div className="overflow-x-auto rounded-lg bg-[#f6f7f9] p-2 pb-3">
          <svg
            width={chart.width}
            height={chart.height}
            role="img"
            aria-label="Rating progression"
            className="block"
          >
            {/* Rank tier band backgrounds (drawn first; labels drawn last so they sit on top of the line) */}
            {chart.bands.map((b, i) => (
              <rect key={`band-${i}`} x={44} y={b.y} width={chart.width - 44 - 16} height={b.h} fill={b.fill} />
            ))}
            {/* Gridlines + y-axis labels */}
            {chart.gridlines.map((g, i) => (
              <g key={`grid-${i}`}>
                <line x1={44} y1={g.y} x2={chart.width - 16} y2={g.y} stroke="#cbd5e1" strokeWidth={0.5} strokeDasharray="2,2" />
                <text x={4} y={g.y + 3} fontSize={9} fill="#64748b">{g.label}</text>
              </g>
            ))}
            {/* Per-segment colored line (thicker for visibility) */}
            {chart.segments.map((s, i) => (
              <line
                key={`seg-${i}`}
                x1={s.x1}
                y1={s.y1}
                x2={s.x2}
                y2={s.y2}
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
              />
            ))}
            {/* Per-contest dots with hover tooltips */}
            {chart.dots.map((d, i) => (
              <g key={`dot-${i}`}>
                <circle
                  cx={d.x}
                  cy={d.y}
                  r={hoveredIdx === i ? 4.5 : 2.5}
                  fill={d.color}
                  stroke="#fff"
                  strokeWidth={1}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
                <circle
                  cx={d.x}
                  cy={d.y}
                  r={8}
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              </g>
            ))}
            {/* Band labels drawn AFTER the line so they sit on top; each label has an
                opaque background rect (matching the band fill) so lines passing underneath
                don't bleed through the text. */}
            {chart.bands.map((b, i) => {
              const labelW = b.label.length * 5.4 + 8;
              const labelH = 12;
              const labelX = 48;
              const labelY = b.labelY - 9;
              return (
                <g key={`band-label-${i}`}>
                  <rect x={labelX} y={labelY} width={labelW} height={labelH} rx={2} fill={b.fill} />
                  <text
                    x={labelX + 4}
                    y={b.labelY}
                    fontSize={9}
                    fontWeight={500}
                    fill="#475569"
                  >
                    {b.label}
                  </text>
                </g>
              );
            })}
            {/* Tooltip when a dot is hovered */}
            {hoveredIdx !== null && chart.dots[hoveredIdx] && (() => {
              const d = chart.dots[hoveredIdx];
              const tooltipW = 180;
              const tooltipH = 64;
              // Flip above/below the dot to avoid top overflow; clamp x to stay inside.
              const flipBelow = d.y - tooltipH - 8 < 14;
              const tipY = flipBelow ? d.y + 10 : d.y - tooltipH - 10;
              const tipX = Math.max(44, Math.min(chart.width - 16 - tooltipW, d.x - tooltipW / 2));
              const deltaStr = d.delta >= 0 ? `+${d.delta}` : `${d.delta}`;
              const deltaColor = d.delta > 0 ? '#16a34a' : d.delta < 0 ? '#dc2626' : '#475569';
              return (
                <g key="tooltip">
                  <rect
                    x={tipX}
                    y={tipY}
                    width={tooltipW}
                    height={tooltipH}
                    rx={4}
                    fill="#1e293b"
                    opacity={0.95}
                  />
                  <text x={tipX + 8} y={tipY + 14} fontSize={9} fill="#cbd5e1">{d.date}</text>
                  <text x={tipX + 8} y={tipY + 28} fontSize={9} fill="#e2e8f0" fontWeight="bold">
                    {d.contestName.length > 28 ? d.contestName.slice(0, 27) + '…' : d.contestName}
                  </text>
                  <text x={tipX + 8} y={tipY + 44} fontSize={9} fill="#cbd5e1">
                    {d.oldRating} → {d.newRating}
                  </text>
                  <text x={tipX + 8} y={tipY + 58} fontSize={10} fill={deltaColor} fontWeight="bold">
                    {deltaStr} rating
                  </text>
                </g>
              );
            })()}
            {/* Month labels on x-axis */}
            {chart.monthLabels.map((m, i) => (
              <text
                key={`mo-${i}`}
                x={m.x}
                y={chart.height - 12}
                fontSize={9}
                fill="#64748b"
                textAnchor="middle"
              >
                {m.text}
              </text>
            ))}
          </svg>
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-[var(--border-subtle)] bg-white/[0.02] p-3 text-xs sm:grid-cols-3">
        <div>
          <div className="text-ash">Solved (distinct)</div>
          <div className="font-medium">{stats.solvedTotal}</div>
        </div>
        <div>
          <div className="text-ash">AC streak (days)</div>
          <div className="font-medium">{stats.acStreak}</div>
        </div>
        <div>
          <div className="text-ash">Longest AC streak</div>
          <div className="font-medium">{stats.longestAcStreak}</div>
        </div>
        <div>
          <div className="text-ash">Rating ups</div>
          <div className="font-medium text-success">{stats.ratingUps}</div>
        </div>
        <div>
          <div className="text-ash">Rating downs</div>
          <div className="font-medium text-danger">{stats.ratingDowns}</div>
        </div>
        <div>
          <div className="text-ash">Contribution</div>
          <div className="font-medium">{userInfo.contribution >= 0 ? '+' : ''}{userInfo.contribution}</div>
        </div>
      </div>

      {buckets.length > 0 ? (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-white/[0.02] p-3 text-xs">
          <div className="mb-2 text-ash">Solved by problem rating</div>
          <div className="flex flex-col gap-1">
            {buckets.map(([bucket, count]) => (
              <div key={bucket} className="flex items-center gap-2">
                <span className="w-20 text-ash">{bucket}</span>
                <div className="relative h-3 flex-1 rounded bg-white/[0.06]">
                  <div
                    className="absolute left-0 top-0 h-3 rounded bg-codeforces"
                    style={{ width: `${(count / maxBucketCount) * 100}%` }}
                  />
                </div>
                <span className="w-8 text-right tabular-nums">{count}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

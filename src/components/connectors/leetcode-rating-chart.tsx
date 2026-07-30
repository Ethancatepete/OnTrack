'use client';

import { useEffect, useState } from 'react';

type RatingPoint = {
  contestTitle: string;
  timestamp: number;
  rating: number;
  ranking: number;
  delta: number;
};

type Stats = {
  currentRating: number | null;
  maxRating: number | null;
  contestCount: number;
  ratingUps: number;
  ratingDowns: number;
  bestRank: number | null;
  topPercentage: number | null;
  globalRanking: number | null;
  totalActiveDays: number | null;
  solvedByDifficulty: { easy: number; medium: number; hard: number; total: number };
};

type Response = {
  handle: string;
  points: RatingPoint[];
  stats: Stats;
};

type Status = 'idle' | 'loading' | 'loaded' | 'error';

// LeetCode doesn't expose named rank tiers with colors. We draw a single clean
// line (color = brand orange) with dots + hover tooltips for rating + delta.
const LINE_COLOR = '#ffa116';

// Y-axis range: covers everyone from unrated (0) to top competitive programmers (~3700).
const Y_MIN = 0;
const Y_MAX = 3800;

function buildChart(points: RatingPoint[]): {
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  gridlines: Array<{ y: number; label: number }>;
  monthLabels: Array<{ x: number; text: string }>;
  dots: Array<{
    x: number;
    y: number;
    contestTitle: string;
    date: string;
    rating: number;
    delta: number;
    ranking: number;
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
    return { segments: [], gridlines: [], monthLabels: [], dots: [], width, height };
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
      y1: yFor(p0.rating),
      x2: xForT(p1.timestamp * 1000),
      y2: yFor(p1.rating)
    });
  }

  // Gridlines every 200 rating points (0, 200, … 3800).
  const gridlines = [];
  for (let r = 0; r <= Y_MAX; r += 200) {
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

  const dots = points.map((p) => ({
    x: xForT(p.timestamp * 1000),
    y: yFor(p.rating),
    contestTitle: p.contestTitle,
    date: new Date(p.timestamp * 1000).toISOString().slice(0, 10),
    rating: p.rating,
    delta: p.delta,
    ranking: p.ranking
  }));

  return { segments, gridlines, monthLabels, dots, width, height };
}

export function LeetcodeRatingChart() {
  const [status, setStatus] = useState<Status>('idle');
  const [data, setData] = useState<Response | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setStatus('loading');
      try {
        const r = await fetch('/api/connectors/leetcode/rating');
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
    return <p className="text-sm text-ash">Loading LeetCode rating…</p>;
  }
  if (status === 'error') {
    return <p role="alert" className="text-sm text-danger">{error ?? 'Failed to load'}</p>;
  }
  if (!data) {
    return <p className="text-sm text-ash">Save your LeetCode username above to see the rating chart.</p>;
  }

  const { points, stats, handle } = data;
  const chart = buildChart(points);
  const totalSolved = stats.solvedByDifficulty.total || (stats.solvedByDifficulty.easy + stats.solvedByDifficulty.medium + stats.solvedByDifficulty.hard);
  const difficultyBars = [
    { label: 'Easy', count: stats.solvedByDifficulty.easy, color: '#00af9b' },
    { label: 'Medium', count: stats.solvedByDifficulty.medium, color: '#ffa116' },
    { label: 'Hard', count: stats.solvedByDifficulty.hard, color: '#ff375f' }
  ];
  const maxDiffCount = Math.max(1, ...difficultyBars.map((d) => d.count));

  return (
    <section aria-label="LeetCode rating" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        <span className="font-medium" style={{ color: LINE_COLOR }}>
          {handle} — {stats.currentRating ? stats.currentRating.toFixed(0) : 'unrated'}
        </span>
        <span className="text-ash">Max: <strong className="text-bone">{stats.maxRating ? stats.maxRating.toFixed(0) : '—'}</strong></span>
        <span className="text-ash">Contests: <strong className="text-bone">{stats.contestCount}</strong></span>
        {stats.globalRanking !== null ? <span className="text-ash">Global rank: <strong className="text-bone">#{stats.globalRanking}</strong></span> : null}
        {stats.topPercentage !== null ? <span className="text-ash">Top: <strong className="text-bone">{stats.topPercentage}%</strong></span> : null}
      </div>

      {points.length === 0 ? (
        <p className="text-sm text-ash">No rated contests yet.</p>
      ) : (
        <div className="overflow-x-auto pb-2">
          <svg width={chart.width} height={chart.height} role="img" aria-label="LeetCode rating progression" className="block">
            {/* Gridlines + y-axis labels. LeetCode's own chart has no rank
                bands, so this one is themed dark to sit on the card directly. */}
            {chart.gridlines.map((g, i) => (
              <g key={`grid-${i}`}>
                <line x1={44} y1={g.y} x2={chart.width - 16} y2={g.y} stroke="rgba(245,241,232,0.12)" strokeWidth={0.5} strokeDasharray="2,2" />
                <text x={4} y={g.y + 3} fontSize={9} fill="#6b6660">{g.label}</text>
              </g>
            ))}
            {/* Per-segment line */}
            {chart.segments.map((s, i) => (
              <line key={`seg-${i}`} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={LINE_COLOR} strokeWidth={2} strokeLinecap="round" />
            ))}
            {/* Per-contest dots + hit targets */}
            {chart.dots.map((d, i) => (
              <g key={`dot-${i}`}>
                <circle
                  cx={d.x}
                  cy={d.y}
                  r={hoveredIdx === i ? 4.5 : 2.5}
                  fill={LINE_COLOR}
                  stroke="#141416"
                  strokeWidth={1}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
                <circle cx={d.x} cy={d.y} r={8} fill="transparent" style={{ cursor: 'pointer' }} onMouseEnter={() => setHoveredIdx(i)} onMouseLeave={() => setHoveredIdx(null)} />
              </g>
            ))}
            {/* Tooltip */}
            {hoveredIdx !== null && chart.dots[hoveredIdx] && (() => {
              const d = chart.dots[hoveredIdx];
              const tooltipW = 200;
              const tooltipH = 64;
              const flipBelow = d.y - tooltipH - 8 < 14;
              const tipY = flipBelow ? d.y + 10 : d.y - tooltipH - 10;
              const tipX = Math.max(44, Math.min(chart.width - 16 - tooltipW, d.x - tooltipW / 2));
              const deltaStr = d.delta >= 0 ? `+${d.delta.toFixed(1)}` : `${d.delta.toFixed(1)}`;
              const deltaColor = d.delta > 0 ? '#16a34a' : d.delta < 0 ? '#dc2626' : '#475569';
              return (
                <g key="tooltip">
                  <rect x={tipX} y={tipY} width={tooltipW} height={tooltipH} rx={4} fill="#1e293b" opacity={0.95} />
                  <text x={tipX + 8} y={tipY + 14} fontSize={9} fill="#cbd5e1">{d.date}</text>
                  <text x={tipX + 8} y={tipY + 28} fontSize={9} fill="#e2e8f0" fontWeight={500}>
                    {d.contestTitle.length > 30 ? d.contestTitle.slice(0, 29) + '…' : d.contestTitle}
                  </text>
                  <text x={tipX + 8} y={tipY + 44} fontSize={9} fill="#cbd5e1">Rank #{d.ranking} · Rating {d.rating.toFixed(1)}</text>
                  <text x={tipX + 8} y={tipY + 58} fontSize={10} fill={deltaColor} fontWeight={500}>{deltaStr} rating</text>
                </g>
              );
            })()}
            {/* Month labels on x-axis */}
            {chart.monthLabels.map((m, i) => (
              <text key={`mo-${i}`} x={m.x} y={chart.height - 12} fontSize={9} fill="#6b6660" textAnchor="middle">{m.text}</text>
            ))}
          </svg>
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-[var(--border-subtle)] bg-white/[0.02] p-3 text-xs sm:grid-cols-3">
        <div>
          <div className="text-ash">Total solved</div>
          <div className="font-medium">{totalSolved}</div>
        </div>
        <div>
          <div className="text-ash">Active days</div>
          <div className="font-medium">{stats.totalActiveDays ?? '—'}</div>
        </div>
        <div>
          <div className="text-ash">Best rank</div>
          <div className="font-medium">#{stats.bestRank ?? '—'}</div>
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
          <div className="text-ash">Contests</div>
          <div className="font-medium">{stats.contestCount}</div>
        </div>
      </div>

      <div className="rounded-lg border border-[var(--border-subtle)] bg-white/[0.02] p-3 text-xs">
        <div className="mb-2 text-ash">Solved by difficulty</div>
        <div className="flex flex-col gap-2">
          {difficultyBars.map((d) => (
            <div key={d.label} className="flex items-center gap-2">
              <span className="w-16 text-ash">{d.label}</span>
              <div className="relative h-3 flex-1 rounded bg-white/[0.06]">
                <div className="absolute left-0 top-0 h-3 rounded" style={{ width: `${(d.count / maxDiffCount) * 100}%`, backgroundColor: d.color }} />
              </div>
              <span className="w-8 text-right tabular-nums">{d.count}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

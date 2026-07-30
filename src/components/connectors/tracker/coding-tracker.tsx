'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { PlatformCard, type PlatformRecentItem } from './platform-card';
import { lastDays, type HeatmapDay } from './mini-heatmap';
import { StreakHeader } from './streak-header';
import {
  NextContestCountdown,
  type ContestCountdownStats,
  type UpcomingContest
} from './next-contest-countdown';
import { CodeforcesIcon, GitHubIcon, LeetCodeIcon } from './icons';

/* ── shapes returned by the existing connector routes ───────────────── */

type LeetcodeActivity = {
  days: HeatmapDay[];
  totalSubmissions: number;
  currentStreak: number;
  longestStreak: number;
};
type LeetcodeRating = {
  points: Array<{ contestTitle: string; timestamp: number; rating: number; delta: number }>;
  stats: {
    currentRating: number | null;
    solvedByDifficulty: { easy: number; medium: number; hard: number; total: number };
  };
};
type CodeforcesActivity = {
  days: HeatmapDay[];
  totalAc: number;
  acStreak: number;
  longestAcStreak: number;
};
type CodeforcesRating = {
  points: Array<{ contestId: number; contestName: string; delta: number }>;
  stats: {
    currentRating: number | null;
    maxRating: number | null;
    rank: string | null;
    contestCount: number;
    ratingUps: number;
  };
};
type GithubContributions = {
  total: number;
  days: HeatmapDay[];
  currentStreak: number;
  longestStreak: number;
  stats: {
    totalContributions: number;
    totalCommits: number;
    totalIssues: number;
    totalPullRequests: number;
    totalPullRequestReviews: number;
    totalRepositories: number;
  };
};

/**
 * Fetches JSON, returning null instead of throwing when the connector isn't
 * configured. The routes answer 404 when no handle/credential is stored, which
 * is a normal state for a fresh account rather than an error worth surfacing.
 */
async function loadOrNull<T>(url: string, signal: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Count logged for today, or 0 when the series doesn't reach today. */
function countToday(days: HeatmapDay[] | undefined): number {
  if (!days || days.length === 0) return 0;
  const today = todayUtc();
  const match = days[days.length - 1]?.date === today ? days[days.length - 1] : days.find((d) => d.date === today);
  return match?.count ?? 0;
}

function signed(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

/** Most recent `n` contests, newest first. */
function recentContests<T>(points: T[] | undefined, n: number): T[] {
  if (!points || points.length === 0) return [];
  return points.slice(-n).reverse();
}

function PlatformPlaceholder({
  icon,
  name,
  accent,
  hint
}: {
  icon: React.ReactNode;
  name: string;
  accent: string;
  hint: string;
}) {
  return (
    <Card className="flex flex-col gap-2 p-5">
      <div className="flex items-center gap-2 opacity-50">
        {icon}
        <span className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-bone">{name}</span>
      </div>
      <p className="text-[0.8125rem] text-ash">{hint}</p>
      <div
        className="mt-auto h-1 w-10 rounded-full"
        style={{ background: `${accent}55` }}
        aria-hidden="true"
      />
    </Card>
  );
}

function SkeletonCard() {
  return (
    <Card className="p-5">
      <div className="h-4 w-24 rounded bg-white/[0.06]" />
      <div className="mt-4 flex gap-4">
        <div className="h-14 flex-1 rounded-lg bg-white/[0.04]" />
        <div className="h-14 flex-1 rounded-lg bg-white/[0.04]" />
      </div>
      <div className="mt-4 h-4 w-full rounded bg-white/[0.04]" />
      <div className="mt-4 h-16 w-full rounded bg-white/[0.03]" />
    </Card>
  );
}

/**
 * The coding tracker section: a streak masthead, one card per platform, and a
 * live countdown to the next Codeforces contest.
 *
 * All six connector endpoints are requested in parallel and each is allowed to
 * fail independently, so an unconfigured LeetCode handle doesn't blank out the
 * GitHub card. No new API routes are introduced — this is purely a presentation
 * layer over the routes the existing charts already use.
 */
export function CodingTracker() {
  const [loading, setLoading] = useState(true);
  const [lcActivity, setLcActivity] = useState<LeetcodeActivity | null>(null);
  const [lcRating, setLcRating] = useState<LeetcodeRating | null>(null);
  const [cfActivity, setCfActivity] = useState<CodeforcesActivity | null>(null);
  const [cfRating, setCfRating] = useState<CodeforcesRating | null>(null);
  const [gh, setGh] = useState<GithubContributions | null>(null);
  const [contests, setContests] = useState<UpcomingContest[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    (async () => {
      const [a, b, c, d, e, f] = await Promise.all([
        loadOrNull<LeetcodeActivity>('/api/connectors/leetcode/activity', signal),
        loadOrNull<LeetcodeRating>('/api/connectors/leetcode/rating', signal),
        loadOrNull<CodeforcesActivity>('/api/connectors/codeforces/activity', signal),
        loadOrNull<CodeforcesRating>('/api/connectors/codeforces/rating', signal),
        loadOrNull<GithubContributions>('/api/connectors/github/contributions', signal),
        loadOrNull<{ contests: UpcomingContest[] }>(
          '/api/connectors/codeforces/contests/upcoming',
          signal
        )
      ]);
      if (signal.aborted) return;

      setLcActivity(a);
      setLcRating(b);
      setCfActivity(c);
      setCfRating(d);
      setGh(e);
      setContests(f?.contests ?? []);
      setLoading(false);
    })();

    return () => controller.abort();
  }, []);

  const lcRecent: PlatformRecentItem[] = recentContests(lcRating?.points, 4).map((p) => ({
    id: `lc-${p.timestamp}`,
    text: p.contestTitle,
    tag: signed(p.delta),
    done: p.delta >= 0
  }));

  const cfRecent: PlatformRecentItem[] = recentContests(cfRating?.points, 4).map((p) => ({
    id: `cf-${p.contestId}`,
    text: p.contestName,
    tag: signed(p.delta),
    done: p.delta >= 0
  }));

  // GitHub has no per-commit feed in this app (there is no list endpoint for
  // synced tasks), so the slot shows the real contribution breakdown instead of
  // a fabricated commit log.
  const ghRecent: PlatformRecentItem[] = gh
    ? [
        { id: 'gh-pr', text: 'Pull requests', tag: String(gh.stats.totalPullRequests), done: gh.stats.totalPullRequests > 0 },
        { id: 'gh-rev', text: 'Reviews', tag: String(gh.stats.totalPullRequestReviews), done: gh.stats.totalPullRequestReviews > 0 },
        { id: 'gh-iss', text: 'Issues', tag: String(gh.stats.totalIssues), done: gh.stats.totalIssues > 0 },
        { id: 'gh-all', text: 'Total contributions', tag: String(gh.stats.totalContributions), done: gh.stats.totalContributions > 0 }
      ]
    : [];

  const streaks = [lcActivity?.currentStreak ?? 0, cfActivity?.acStreak ?? 0, gh?.currentStreak ?? 0];
  const activeToday =
    countToday(lcActivity?.days) > 0 || countToday(cfActivity?.days) > 0 || countToday(gh?.days) > 0;

  const nextContest = contests.length > 0 ? [...contests].sort((x, y) => x.startTimeSeconds - y.startTimeSeconds)[0] : null;
  const countdownStats: ContestCountdownStats | null = cfRating
    ? {
        currentRating: cfRating.stats.currentRating,
        maxRating: cfRating.stats.maxRating,
        rank: cfRating.stats.rank,
        contestCount: cfRating.stats.contestCount,
        ratingUps: cfRating.stats.ratingUps
      }
    : null;

  return (
    <section aria-label="Coding tracker">
      <StreakHeader streaks={streaks} activeToday={activeToday} />

      <div className="mb-3.5 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3.5">
        {loading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : (
          <>
            {lcActivity ? (
              <PlatformCard
                icon={<LeetCodeIcon size={22} />}
                name="LeetCode"
                accent="#ffa116"
                streak={lcActivity.currentStreak}
                stat1={{ value: lcRating?.stats.solvedByDifficulty.total ?? null, label: 'SOLVED' }}
                stat2={{ value: countToday(lcActivity.days), label: 'TODAY' }}
                heatmap={lastDays(lcActivity.days, 14)}
                recent={lcRecent}
                recentLabel="Recent contests"
                recentEmpty="No rated contests yet."
              />
            ) : (
              <PlatformPlaceholder
                icon={<LeetCodeIcon size={22} />}
                name="LeetCode"
                accent="#ffa116"
                hint="Not connected — add your handle below to track solves and streaks."
              />
            )}

            {cfActivity ? (
              <PlatformCard
                icon={<CodeforcesIcon size={22} />}
                name="Codeforces"
                accent="#1a8cff"
                streak={cfActivity.acStreak}
                stat1={{ value: cfRating?.stats.currentRating ?? null, label: 'RATING' }}
                stat2={{ value: cfRating?.stats.contestCount ?? null, label: 'CONTESTS' }}
                heatmap={lastDays(cfActivity.days, 14)}
                recent={cfRecent}
                recentLabel="Recent contests"
                recentEmpty="No rated contests yet."
              />
            ) : (
              <PlatformPlaceholder
                icon={<CodeforcesIcon size={22} />}
                name="Codeforces"
                accent="#1a8cff"
                hint="Not connected — add your handle below to track ACs and rating."
              />
            )}

            {gh ? (
              <PlatformCard
                icon={<GitHubIcon size={22} />}
                name="GitHub"
                accent="#84cc16"
                streak={gh.currentStreak}
                stat1={{ value: gh.stats.totalCommits, label: 'COMMITS' }}
                stat2={{ value: gh.stats.totalRepositories, label: 'REPOS' }}
                heatmap={lastDays(gh.days, 14)}
                recent={ghRecent}
                recentLabel="Contribution breakdown"
                recentEmpty="No contributions recorded."
              />
            ) : (
              <PlatformPlaceholder
                icon={<GitHubIcon size={22} />}
                name="GitHub"
                accent="#84cc16"
                hint="Not connected — save a personal access token below to track commits."
              />
            )}
          </>
        )}
      </div>

      {nextContest && <NextContestCountdown contest={nextContest} stats={countdownStats} />}
    </section>
  );
}

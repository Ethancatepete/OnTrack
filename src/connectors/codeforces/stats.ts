import type { RatingHistoryEntry, CodeforcesSubmission } from './client';

/**
 * Aggregate stats derived from rating history + submissions.
 * - currentRating / maxRating / rank come from rating history's last entry (or user.info).
 * - ratingUps / ratingDowns: count of contests where rating increased vs decreased.
 * - bestRank: lowest numeric rank (rank 1 is best) across all contests.
 * - solvedTotal: count of distinct problems with verdict OK.
 * - solvedByRatingBucket: counts distinct problems grouped by problem rating bucket.
 * - acStreak: consecutive UTC days (ending today or yesterday) with at least 1 OK submission.
 * - longestAcStreak: longest run of consecutive UTC days with at least 1 OK submission.
 */
export type CodeforcesStats = {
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

export type RatingPoint = {
  contestId: number;
  contestName: string;
  timestamp: number;
  oldRating: number;
  newRating: number;
  rank: number;
  delta: number;
};

export function toRatingPoints(history: RatingHistoryEntry[]): RatingPoint[] {
  return history.map((e) => ({
    contestId: e.contestId,
    contestName: e.contestName,
    timestamp: e.ratingUpdateTimeSeconds,
    oldRating: e.oldRating,
    newRating: e.newRating,
    rank: e.rank,
    delta: e.newRating - e.oldRating
  }));
}

function distinctSolved(submissions: CodeforcesSubmission[]): Map<string, number> {
  const solved = new Map<string, number>(); // key `contestId:index` → problem rating (or 0)
  for (const s of submissions) {
    if (s.verdict !== 'OK') continue;
    const key = `${s.problem.contestId}:${s.problem.index}`;
    if (!solved.has(key)) {
      solved.set(key, s.problem.rating ?? 0);
    }
  }
  return solved;
}

function bucketKey(rating: number): string {
  if (rating <= 0) return 'Unrated';
  const lo = Math.floor(rating / 100) * 100;
  return `${lo}-${lo + 99}`;
}

function computeAcStreaks(submissions: CodeforcesSubmission[]): { current: number; longest: number } {
  const acDays = new Set<string>();
  for (const s of submissions) {
    if (s.verdict !== 'OK') continue;
    const day = new Date(s.creationTimeSeconds * 1000).toISOString().slice(0, 10);
    acDays.add(day);
  }
  if (acDays.size === 0) return { current: 0, longest: 0 };
  const sortedDays = Array.from(acDays).sort();
  let longest = 0;
  let running = 1;
  for (let i = 1; i < sortedDays.length; i++) {
    const prev = new Date(sortedDays[i - 1] + 'T00:00:00Z');
    const curr = new Date(sortedDays[i] + 'T00:00:00Z');
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
    if (diffDays === 1) {
      running += 1;
    } else {
      if (running > longest) longest = running;
      running = 1;
    }
  }
  if (running > longest) longest = running;

  // Current streak: count back from today (or yesterday if today has no AC yet).
  const todayUtc = new Date().toISOString().slice(0, 10);
  let cursor = new Date(todayUtc + 'T00:00:00Z');
  if (!acDays.has(todayUtc)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!acDays.has(cursor.toISOString().slice(0, 10))) return { current: 0, longest };
  }
  let current = 0;
  while (acDays.has(cursor.toISOString().slice(0, 10))) {
    current += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { current, longest };
}

export function computeStats(
  history: RatingHistoryEntry[],
  submissions: CodeforcesSubmission[]
): CodeforcesStats {
  const points = toRatingPoints(history);
  const last = points[points.length - 1];
  let ratingUps = 0;
  let ratingDowns = 0;
  let bestRank: number | null = null;
  for (const p of points) {
    if (p.delta > 0) ratingUps += 1;
    else if (p.delta < 0) ratingDowns += 1;
    if (bestRank === null || p.rank < bestRank) bestRank = p.rank;
  }
  const solved = distinctSolved(submissions);
  const solvedByRatingBucket: Record<string, number> = {};
  for (const rating of solved.values()) {
    const k = bucketKey(rating);
    solvedByRatingBucket[k] = (solvedByRatingBucket[k] ?? 0) + 1;
  }
  const acStreaks = computeAcStreaks(submissions);
  return {
    currentRating: last ? last.newRating : null,
    maxRating: last ? Math.max(...points.map((p) => p.newRating)) : null,
    rank: last ? null : null, // rank string comes from user.info, not derivable here
    contestCount: points.length,
    ratingUps,
    ratingDowns,
    bestRank,
    solvedTotal: solved.size,
    solvedByRatingBucket,
    acStreak: acStreaks.current,
    longestAcStreak: acStreaks.longest
  };
}

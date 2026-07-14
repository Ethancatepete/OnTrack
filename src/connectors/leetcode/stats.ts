import type { LeetcodeContestHistoryEntry, LeetcodeDifficultyCount } from './client';

export type RatingPoint = {
  contestTitle: string;
  timestamp: number; // epoch seconds
  rating: number;
  ranking: number;
  delta: number; // rating change from previous contest
};

export type LeetcodeStats = {
  currentRating: number | null;
  maxRating: number | null;
  contestCount: number;
  ratingUps: number;
  ratingDowns: number;
  bestRank: number | null; // smallest numeric ranking
  topPercentage: number | null;
  globalRanking: number | null;
  totalActiveDays: number | null;
  solvedByDifficulty: { easy: number; medium: number; hard: number; total: number };
};

export function toRatingPoints(history: LeetcodeContestHistoryEntry[]): RatingPoint[] {
  return history.map((e, i) => ({
    contestTitle: e.contest.title,
    timestamp: e.contest.startTime,
    rating: e.rating,
    ranking: e.ranking,
    delta: i === 0 ? 0 : e.rating - history[i - 1].rating
  }));
}

export function computeStats(
  history: LeetcodeContestHistoryEntry[],
  acByDifficulty: LeetcodeDifficultyCount[],
  currentRanking: {
    rating: number;
    globalRanking: number;
    topPercentage: number;
    attendedContestsCount: number;
  } | null,
  totalActiveDays: number | null
): LeetcodeStats {
  const points = toRatingPoints(history);
  let ratingUps = 0;
  let ratingDowns = 0;
  let bestRank: number | null = null;
  for (const p of points) {
    if (p.delta > 0) ratingUps += 1;
    else if (p.delta < 0) ratingDowns += 1;
    if (bestRank === null || p.ranking < bestRank) bestRank = p.ranking;
  }

  const byDiff = { easy: 0, medium: 0, hard: 0, total: 0 };
  for (const entry of acByDifficulty) {
    const d = entry.difficulty.toLowerCase();
    if (d === 'easy') byDiff.easy = entry.count;
    else if (d === 'medium') byDiff.medium = entry.count;
    else if (d === 'hard') byDiff.hard = entry.count;
    else if (d === 'all') byDiff.total = entry.count;
  }

  return {
    currentRating: currentRanking ? currentRanking.rating : (points[points.length - 1]?.rating ?? null),
    maxRating: points.length > 0 ? Math.max(...points.map((p) => p.rating)) : (currentRanking?.rating ?? null),
    contestCount: currentRanking ? currentRanking.attendedContestsCount : points.length,
    ratingUps,
    ratingDowns,
    bestRank,
    topPercentage: currentRanking ? currentRanking.topPercentage : null,
    globalRanking: currentRanking ? currentRanking.globalRanking : null,
    totalActiveDays,
    solvedByDifficulty: byDiff
  };
}

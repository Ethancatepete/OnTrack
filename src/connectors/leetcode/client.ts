/**
 * LeetCode public GraphQL API client — no auth required, just a username.
 * LeetCode exposes three relevant queries for our use case:
 *   - userContestRanking: current rating + global rank
 *   - userContestRankingHistory: per-contest rating + timestamp
 *   - matchedUser: submission calendar (JSON string), streak, AC counts by difficulty
 *
 * Note: LeetCode distinguishes `username` (login) from `userSlug` (URL-safe handle).
 * For most users they're the same. We use `username` everywhere — LeetCode accepts
 * both forms for these queries.
 */

const ENDPOINT = 'https://leetcode.com/graphql';

export class LeetcodeClientError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'LeetcodeClientError';
    this.status = status;
  }
}

type GraphQLResponse<T> = { data?: T; errors?: Array<{ message: string }> };

async function lcFetch<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Referer: 'https://leetcode.com'
    },
    body: JSON.stringify({ query, variables })
  });

  if (!response.ok) {
    throw new LeetcodeClientError(`LeetCode GraphQL HTTP ${response.status}`, response.status);
  }

  const body = (await response.json()) as GraphQLResponse<T>;
  if (body.errors?.length) {
    throw new LeetcodeClientError(`LeetCode GraphQL: ${body.errors.map((e) => e.message).join('; ')}`, 200);
  }
  if (!body.data) {
    throw new LeetcodeClientError('LeetCode GraphQL returned no data', 200);
  }
  return body.data;
}

export type LeetcodeContestRanking = {
  rating: number;
  globalRanking: number;
  totalParticipants: number;
  attendedContestsCount: number;
  topPercentage: number;
};

export type LeetcodeContestHistoryEntry = {
  contest: { title: string; startTime: number };
  rating: number;
  ranking: number;
  trendDirection: 'UP' | 'DOWN' | 'FLAT';
};

export type LeetcodeDifficultyCount = { difficulty: string; count: number; submissions: number };

export type LeetcodeSubmissionStats = {
  acSubmissionNum: LeetcodeDifficultyCount[];
};

export type LeetcodeUserCalendar = {
  streak: number;
  totalActiveDays: number;
};

/**
 * submissionCalendar comes back as a JSON-encoded string mapping
 * Unix epoch seconds (UTC midnight) → submission count for that day.
 * We parse it into a Map<UTC-day-key, count>.
 */
export type ParsedCalendar = Map<string, number>; // 'YYYY-MM-DD' → count

export type LeetcodeMatchedUser = {
  submitStatsGlobal: LeetcodeSubmissionStats;
  userCalendar: LeetcodeUserCalendar;
  submissionCalendar: string; // JSON string
};

export async function fetchContestRanking(username: string): Promise<LeetcodeContestRanking | null> {
  const query = `
    query($username: String!) {
      userContestRanking(username: $username) {
        rating
        globalRanking
        totalParticipants
        attendedContestsCount
        topPercentage
      }
    }
  `;
  const data = await lcFetch<{ userContestRanking: LeetcodeContestRanking | null }>(query, { username });
  return data.userContestRanking;
}

export async function fetchContestHistory(username: string): Promise<LeetcodeContestHistoryEntry[]> {
  const query = `
    query($username: String!) {
      userContestRankingHistory(username: $username) {
        contest { title startTime }
        rating
        ranking
        trendDirection
      }
    }
  `;
  const data = await lcFetch<{ userContestRankingHistory: LeetcodeContestHistoryEntry[] }>(query, { username });
  return data.userContestRankingHistory ?? [];
}

export async function fetchMatchedUser(username: string): Promise<LeetcodeMatchedUser | null> {
  const query = `
    query($username: String!) {
      matchedUser(username: $username) {
        submitStatsGlobal {
          acSubmissionNum { difficulty count submissions }
        }
        userCalendar { streak totalActiveDays }
        submissionCalendar
      }
    }
  `;
  const data = await lcFetch<{ matchedUser: LeetcodeMatchedUser | null }>(query, { username });
  return data.matchedUser;
}

/**
 * Parse the submissionCalendar JSON string into a Map<UTC-day-key, count>.
 * LeetCode uses epoch-seconds (UTC midnight) as keys.
 */
export function parseSubmissionCalendar(calendarJson: string): ParsedCalendar {
  const out: ParsedCalendar = new Map();
  if (!calendarJson) return out;
  let parsed: Record<string, number>;
  try {
    parsed = JSON.parse(calendarJson) as Record<string, number>;
  } catch {
    return out;
  }
  for (const [epochStr, count] of Object.entries(parsed)) {
    const key = new Date(Number(epochStr) * 1000).toISOString().slice(0, 10);
    out.set(key, count);
  }
  return out;
}

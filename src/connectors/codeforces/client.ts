/**
 * Codeforces public API client — no auth required, just a handle.
 * Rate limit: 1 req/sec per IP (generous; we issue at most 3 reqs per refresh).
 */

const BASE = 'https://codeforces.com/api';

export class CodeforcesClientError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'CodeforcesClientError';
    this.status = status;
  }
}

type ApiResponse<T> = { status: 'OK' | 'FAILED'; result: T; comment?: string };

async function cfFetch<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    headers: { Accept: 'application/json' }
  });
  let body: ApiResponse<T>;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new CodeforcesClientError(`Codeforces API returned non-JSON (HTTP ${response.status})`, response.status);
  }
  if (response.status !== 200 || body.status !== 'OK') {
    const detail = body.comment ?? `HTTP ${response.status}`;
    throw new CodeforcesClientError(`Codeforces API: ${detail}`, response.status);
  }
  return body.result;
}

export type CodeforcesUserInfo = {
  handle: string;
  rating?: number;
  maxRating?: number;
  rank?: string;
  maxRank?: string;
  organization?: string;
  country?: string;
  contribution: number;
  lastOnlineTimeSeconds: number;
  registrationTimeSeconds: number;
};

export type RatingHistoryEntry = {
  contestId: number;
  contestName: string;
  handle: string;
  rank: number;
  ratingUpdateTimeSeconds: number;
  oldRating: number;
  newRating: number;
};

export type SubmissionVerdict =
  | 'OK'
  | 'WRONG_ANSWER'
  | 'TIME_LIMIT_EXCEEDED'
  | 'MEMORY_LIMIT_EXCEEDED'
  | 'RUNTIME_ERROR'
  | 'CHALLENGED'
  | 'SKIPPED'
  | 'TESTING'
  | 'REJECTED'
  | 'PARTIAL'
  | 'COMPILATION_ERROR'
  | 'IDLE';

export type CodeforcesSubmission = {
  id: number;
  contestId: number;
  creationTimeSeconds: number;
  problem: {
    contestId: number;
    index: string;
    name: string;
    rating?: number;
    tags: string[];
  };
  programmingLanguage: string;
  verdict?: SubmissionVerdict;
  passedTestCount?: number;
};

export async function fetchUserInfo(handle: string): Promise<CodeforcesUserInfo> {
  const result = await cfFetch<CodeforcesUserInfo[]>(`/user.info?handles=${encodeURIComponent(handle)}`);
  return result[0];
}

export async function fetchRatingHistory(handle: string): Promise<RatingHistoryEntry[]> {
  return cfFetch<RatingHistoryEntry[]>(`/user.rating?handle=${encodeURIComponent(handle)}`);
}

export async function fetchSubmissions(handle: string, count: number): Promise<CodeforcesSubmission[]> {
  return cfFetch<CodeforcesSubmission[]>(
    `/user.status?handle=${encodeURIComponent(handle)}&from=1&count=${count}`
  );
}

export type CodeforcesContest = {
  id: number;
  name: string;
  type: string;
  phase: string; // 'BEFORE' | 'CODING' | 'PENDING_SYSTEM_TEST' | 'SYSTEM_TEST' | 'FINISHED'
  durationSeconds: number;
  startTimeSeconds: number;
};

type ContestListResponse = CodeforcesContest[];

/**
 * Fetch upcoming Codeforces contests (phase === 'BEFORE'), sorted by start time ascending.
 * Global endpoint — no handle required. Returns all scheduled contests regardless of
 * whether the user is registered.
 */
export async function fetchUpcomingContests(): Promise<CodeforcesContest[]> {
  const all = await cfFetch<ContestListResponse>('/contest.list');
  const now = Math.floor(Date.now() / 1000);
  return all
    .filter((c) => c.phase === 'BEFORE' && c.startTimeSeconds > now)
    .sort((a, b) => a.startTimeSeconds - b.startTimeSeconds);
}

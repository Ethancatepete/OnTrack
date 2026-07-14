import { GitHubClientError } from './client';

export type ContributionDay = {
  date: string; // YYYY-MM-DD
  count: number;
};

export type ContributionCalendar = {
  total: number;
  days: ContributionDay[];
  currentStreak: number;
  longestStreak: number;
};

export type ContributionStats = {
  totalContributions: number;
  totalCommits: number;
  totalIssues: number;
  totalPullRequests: number;
  totalPullRequestReviews: number;
  totalRepositories: number;
};

type GraphQLResponse<T> = {
  data?: T;
  errors?: Array<{ message: string }>;
};

type ContributionsCollection = {
  contributionCalendar: {
    totalContributions: number;
    weeks: Array<{
      contributionDays: Array<{
        date: string;
        contributionCount: number;
      }>;
    }>;
  };
};

type UserData = {
  user: {
    contributionsCollection: ContributionsCollection;
  };
};

type StatsCollection = {
  contributionCalendar: { totalContributions: number };
  totalCommitContributions: number;
  totalIssueContributions: number;
  totalPullRequestContributions: number;
  totalPullRequestReviewContributions: number;
  totalRepositoryContributions: number;
};

type StatsUserData = {
  user: Record<string, StatsCollection>;
};

async function githubGraphQL<T>(token: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query, variables })
  });

  if (!response.ok) {
    let detail = '';
    try {
      const body = (await response.json()) as { message?: string };
      detail = body.message ?? '';
    } catch {
      // ignore JSON parse errors
    }
    throw new GitHubClientError(`GitHub GraphQL failed: ${response.status} ${detail}`, response.status);
  }

  const body = (await response.json()) as GraphQLResponse<T>;
  if (body.errors?.length) {
    throw new GitHubClientError(`GitHub GraphQL errors: ${body.errors.map((e) => e.message).join('; ')}`, 200);
  }
  if (!body.data) {
    throw new GitHubClientError('GitHub GraphQL returned no data', 200);
  }
  return body.data;
}

/**
 * Fetch the authenticated user's contribution calendar.
 * - No `year`: rolling past 365 days (default).
 * - `year` provided: that calendar year (Jan 1 to today if current year, Jan 1 to Dec 31 otherwise).
 */
export async function fetchContributionCalendar(
  token: string,
  username: string,
  year?: number
): Promise<ContributionCalendar> {
  const to = new Date();
  const from = new Date(to);
  if (year !== undefined) {
    from.setUTCFullYear(year, 0, 1);
    from.setUTCHours(0, 0, 0, 0);
    if (year < to.getUTCFullYear()) {
      to.setUTCFullYear(year, 11, 31);
      to.setUTCHours(23, 59, 59, 999);
    }
  } else {
    from.setDate(from.getDate() - 365);
  }

  const query = `
    query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;

  const data = await githubGraphQL<UserData>(token, query, {
    login: username,
    from: from.toISOString(),
    to: to.toISOString()
  });

  if (!data.user?.contributionsCollection?.contributionCalendar) {
    throw new GitHubClientError('GitHub GraphQL returned no contribution calendar', 200);
  }

  const cal = data.user.contributionsCollection.contributionCalendar;
  const days: ContributionDay[] = cal.weeks.flatMap((w) =>
    w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))
  );

  // Compute streaks based on consecutive days with count > 0 (ending today or yesterday UTC).
  // Today is excluded from the "current streak" if it has 0 contributions (the day isn't over yet).
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let currentStreak = 0;
  let longestStreak = 0;
  let running = 0;
  const todayUtc = new Date().toISOString().slice(0, 10);

  for (let i = sorted.length - 1; i >= 0; i--) {
    const day = sorted[i];
    if (day.date === todayUtc) {
      if (day.count > 0) {
        running += 1;
      }
      continue;
    }
    if (day.count > 0) {
      running += 1;
    } else {
      if (running > longestStreak) longestStreak = running;
      if (currentStreak === 0 && running > 0) {
        currentStreak = running;
        running = 0;
      } else {
        running = 0;
      }
    }
  }
  if (running > 0 && currentStreak === 0) currentStreak = running;
  if (running > longestStreak) longestStreak = running;

  return {
    total: cal.totalContributions,
    days,
    currentStreak,
    longestStreak
  };
}

/**
 * Fetch all-time aggregate contribution counts (no day-by-day breakdown).
 * GitHub's `contributionsCollection` enforces a 1-year max span between `from` and `to`,
 * so we fan out one aliased field per calendar year (2008 → current) in a single GraphQL
 * request and sum the results. Years the user didn't exist on GitHub contribute zero.
 */
export async function fetchContributionStats(token: string, username: string): Promise<ContributionStats> {
  const currentYear = new Date().getUTCFullYear();
  const nowIso = new Date().toISOString();
  const years: number[] = [];
  for (let y = 2008; y <= currentYear; y++) years.push(y);

  const aliases = years.map((y) => {
    const fromIso = new Date(Date.UTC(y, 0, 1)).toISOString();
    const toIso = y === currentYear ? nowIso : new Date(Date.UTC(y, 11, 31, 23, 59, 59)).toISOString();
    return `y${y}: contributionsCollection(from: "${fromIso}", to: "${toIso}") {
        contributionCalendar { totalContributions }
        totalCommitContributions
        totalIssueContributions
        totalPullRequestContributions
        totalPullRequestReviewContributions
        totalRepositoryContributions
      }`;
  }).join('\n');

  const query = `
    query($login: String!) {
      user(login: $login) {
        ${aliases}
      }
    }
  `;

  const data = await githubGraphQL<StatsUserData>(token, query, { login: username });
  if (!data.user) {
    throw new GitHubClientError('GitHub GraphQL returned no contribution stats', 200);
  }

  let totalContributions = 0;
  let totalCommits = 0;
  let totalIssues = 0;
  let totalPullRequests = 0;
  let totalPullRequestReviews = 0;
  let totalRepositories = 0;
  for (const y of years) {
    const c = data.user[`y${y}`];
    if (!c) continue;
    totalContributions += c.contributionCalendar?.totalContributions ?? 0;
    totalCommits += c.totalCommitContributions ?? 0;
    totalIssues += c.totalIssueContributions ?? 0;
    totalPullRequests += c.totalPullRequestContributions ?? 0;
    totalPullRequestReviews += c.totalPullRequestReviewContributions ?? 0;
    totalRepositories += c.totalRepositoryContributions ?? 0;
  }

  return {
    totalContributions,
    totalCommits,
    totalIssues,
    totalPullRequests,
    totalPullRequestReviews,
    totalRepositories
  };
}

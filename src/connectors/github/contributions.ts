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

/**
 * Fetch the authenticated user's contribution calendar for the past 365 days.
 * Uses GitHub GraphQL API — requires the PAT to have GraphQL access (default for classic PATs
 * and fine-grained PATs with "Read access to user" scope).
 */
export async function fetchContributionCalendar(token: string, username: string): Promise<ContributionCalendar> {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - 365);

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

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      query,
      variables: { login: username, from: from.toISOString(), to: to.toISOString() }
    })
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

  const body = (await response.json()) as GraphQLResponse<UserData>;
  if (body.errors?.length) {
    throw new GitHubClientError(`GitHub GraphQL errors: ${body.errors.map((e) => e.message).join('; ')}`, 200);
  }
  if (!body.data?.user?.contributionsCollection?.contributionCalendar) {
    throw new GitHubClientError('GitHub GraphQL returned no contribution calendar', 200);
  }

  const cal = body.data.user.contributionsCollection.contributionCalendar;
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
      // today: count toward streak only if contributed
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
        // streak that was active until today broke here
        currentStreak = running;
        running = 0;
      } else {
        running = 0;
      }
    }
  }
  // handle streak that ran all the way to today without breaking
  if (running > 0 && currentStreak === 0) currentStreak = running;
  if (running > longestStreak) longestStreak = running;
  // also account for today's contribution extending current streak
  const todayCount = sorted.find((d) => d.date === todayUtc)?.count ?? 0;
  if (todayCount > 0) {
    // streak is still active — currentStreak already includes today via the running counter
  }

  return {
    total: cal.totalContributions,
    days,
    currentStreak,
    longestStreak
  };
}

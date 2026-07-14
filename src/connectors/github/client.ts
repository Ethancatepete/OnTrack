export type GitHubIssue = {
  id: number;
  number: number;
  title: string;
  repoFullName: string;
  url: string;
  state: 'open' | 'closed';
  kind: 'issue' | 'pr';
  milestoneDueAt: Date | null;
};

type GitHubSearchResponse = {
  total_count: number;
  incomplete_results: boolean;
  items: Array<{
    id: number;
    number: number;
    title: string;
    html_url: string;
    state: 'open' | 'closed';
    repository_url: string;
    milestone: { due_on: string | null } | null;
    pull_request?: { url: string; html_url: string };
  }>;
};

type GitHubUserResponse = {
  login: string;
};

export class GitHubClientError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'GitHubClientError';
  }
}

async function githubFetch<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    }
  });
  if (!response.ok) {
    let detail = '';
    try {
      const body = (await response.json()) as { message?: string };
      detail = body.message ?? '';
    } catch {
      // ignore JSON parse errors
    }
    throw new GitHubClientError(`GitHub API ${path} failed: ${response.status} ${detail}`, response.status);
  }
  return response.json() as Promise<T>;
}

function repoFullNameFromRepositoryUrl(url: string): string {
  const match = url.match(/repos\/([^/]+\/[^/]+)$/);
  return match ? match[1] : url;
}

export async function fetchAuthenticatedUserLogin(token: string): Promise<string> {
  const user = await githubFetch<GitHubUserResponse>('/user', token);
  return user.login;
}

export async function fetchAssignedIssues(token: string, username: string): Promise<GitHubIssue[]> {
  const query = `assignee:${username}+is:open+is:issue`;
  const data = await githubFetch<GitHubSearchResponse>(`/search/issues?q=${query}&per_page=100`, token);
  return data.items.map(mapSearchItem);
}

export async function fetchInvolvedIssues(token: string, username: string): Promise<GitHubIssue[]> {
  const query = `involves:${username}+is:open`;
  const data = await githubFetch<GitHubSearchResponse>(`/search/issues?q=${query}&per_page=100`, token);
  return data.items.map(mapSearchItem);
}

function mapSearchItem(item: GitHubSearchResponse['items'][number]): GitHubIssue {
  return {
    id: item.id,
    number: item.number,
    title: item.title,
    repoFullName: repoFullNameFromRepositoryUrl(item.repository_url),
    url: item.html_url,
    state: item.state,
    kind: item.pull_request ? 'pr' : 'issue',
    milestoneDueAt: item.milestone?.due_on ? new Date(item.milestone.due_on) : null
  };
}
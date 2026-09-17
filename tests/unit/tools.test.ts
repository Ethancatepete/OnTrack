import { beforeEach, describe, expect, test, vi } from 'vitest';
import { Types } from 'mongoose';
import { setEnvForTesting } from '@/lib/env';
import type { Actor } from '@/lib/auth/authorization';
import { AGENT_TOOLS } from '@/features/agent/tools';

/**
 * Unit tests for the tool registry executors. Like agent-loop.test.ts,
 * everything at the edges is mocked: the Mongoose models (chainable
 * in-memory queries), the manual-task flow, secret decryption, and the
 * provider connectors. What's under test is each executor's own logic —
 * zod arg validation, tenant scoping via the actor, compact result
 * shaping, and per-provider error containment in get_coding_stats.
 */

// vi.mock factories are hoisted above imports, so the mock handles are
// created with vi.hoisted to keep them usable inside the factories.
const {
  taskFind,
  taskFindOneAndUpdate,
  attentionFind,
  emailFind,
  credentialFindOne,
  settingFindOne,
  createManualTask,
  decryptSecret,
  fetchAuthenticatedUserLogin,
  fetchContributionStats,
  fetchUserInfo,
  fetchRatingHistory,
  fetchSubmissions,
  computeCodeforcesStats,
  fetchContestRanking,
  fetchContestHistory,
  fetchMatchedUser,
  computeLeetcodeStats
} = vi.hoisted(() => ({
  taskFind: vi.fn(),
  taskFindOneAndUpdate: vi.fn(),
  attentionFind: vi.fn(),
  emailFind: vi.fn(),
  credentialFindOne: vi.fn(),
  settingFindOne: vi.fn(),
  createManualTask: vi.fn(),
  decryptSecret: vi.fn(),
  fetchAuthenticatedUserLogin: vi.fn(),
  fetchContributionStats: vi.fn(),
  fetchUserInfo: vi.fn(),
  fetchRatingHistory: vi.fn(),
  fetchSubmissions: vi.fn(),
  computeCodeforcesStats: vi.fn(),
  fetchContestRanking: vi.fn(),
  fetchContestHistory: vi.fn(),
  fetchMatchedUser: vi.fn(),
  computeLeetcodeStats: vi.fn()
}));

vi.mock('@/models/task', () => ({
  Task: { find: taskFind, findOneAndUpdate: taskFindOneAndUpdate }
}));
vi.mock('@/models/attention-item', () => ({
  AttentionItem: { find: attentionFind }
}));
vi.mock('@/models/email', () => ({ Email: { find: emailFind } }));
vi.mock('@/models/integration-credential', () => ({
  IntegrationCredential: { findOne: credentialFindOne }
}));
vi.mock('@/models/integration-setting', () => ({
  IntegrationSetting: { findOne: settingFindOne }
}));
vi.mock('@/features/tasks/create-manual-task', () => ({ createManualTask }));
vi.mock('@/lib/crypto/secrets', () => ({ decryptSecret }));
vi.mock('@/connectors/github/client', () => ({ fetchAuthenticatedUserLogin }));
vi.mock('@/connectors/github/contributions', () => ({ fetchContributionStats }));
vi.mock('@/connectors/codeforces/client', () => ({
  fetchUserInfo,
  fetchRatingHistory,
  fetchSubmissions
}));
vi.mock('@/connectors/codeforces/stats', () => ({ computeStats: computeCodeforcesStats }));
vi.mock('@/connectors/leetcode/client', () => ({
  fetchContestRanking,
  fetchContestHistory,
  fetchMatchedUser
}));
vi.mock('@/connectors/leetcode/stats', () => ({ computeStats: computeLeetcodeStats }));

const actor: Actor = { userId: 'user-1', tenantId: 'tenant-1', role: 'owner' };

/** Chainable stand-in for the Mongoose query the executors build:
 * find(...).sort(...).limit(...).lean() — also covers findOne(...).lean()
 * and findOneAndUpdate(...).lean() (sort/limit simply go unused). */
function queryChain(result: unknown) {
  const chain = {
    sort: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    lean: vi.fn(async () => result)
  };
  return chain;
}

const tool = (name: string) => {
  const found = AGENT_TOOLS.find((t) => t.name === name);
  if (!found) throw new Error(`no tool named ${name} in the registry`);
  return found;
};

beforeEach(() => {
  // Reset every edge mock, then install the "empty tenant" defaults:
  // no tasks, no attention items, no emails, no connected providers.
  taskFind.mockReset().mockReturnValue(queryChain([]));
  taskFindOneAndUpdate.mockReset().mockReturnValue(queryChain(null));
  attentionFind.mockReset().mockReturnValue(queryChain([]));
  emailFind.mockReset().mockReturnValue(queryChain([]));
  // findOne(...).lean() chains synchronously like find(), so these return
  // a queryChain whose lean() resolves the doc (null = not connected).
  credentialFindOne.mockReset().mockReturnValue(queryChain(null));
  settingFindOne.mockReset().mockReturnValue(queryChain(null));
  createManualTask.mockReset();
  decryptSecret.mockReset().mockReturnValue('decrypted-token');
  fetchAuthenticatedUserLogin.mockReset().mockResolvedValue('octocat');
  fetchContributionStats.mockReset().mockResolvedValue({
    totalContributions: 120,
    totalCommits: 80,
    totalIssues: 10,
    totalPullRequests: 25,
    totalRepositories: 7
  });
  fetchUserInfo.mockReset().mockResolvedValue({ rank: 'master', rating: 2100, maxRating: 2300 });
  fetchRatingHistory.mockReset().mockResolvedValue([]);
  fetchSubmissions.mockReset().mockResolvedValue([]);
  computeCodeforcesStats.mockReset().mockReturnValue({
    contestCount: 5,
    solvedTotal: 150,
    acStreak: 3,
    currentRating: 1800,
    maxRating: 1900
  });
  fetchContestRanking.mockReset().mockResolvedValue({ ranking: 1500 });
  fetchContestHistory.mockReset().mockResolvedValue([]);
  fetchMatchedUser.mockReset().mockResolvedValue({});
  computeLeetcodeStats.mockReset().mockReturnValue({
    currentRating: 1600,
    maxRating: 1700,
    contestCount: 8,
    solvedByDifficulty: { easy: 50 },
    totalActiveDays: 40
  });
  setEnvForTesting({
    MONGODB_URI: 'mongodb://localhost:27017/towin-test?replicaSet=rs0',
    REDIS_URL: 'redis://localhost:6379',
    AUTH_SECRET: 'test-auth-secret-with-at-least-32-chars',
    ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    OPENROUTER_API_KEY: 'test-openrouter-key'
  });
});

describe('AGENT_TOOLS registry', () => {
  test('exposes the seven v1 tools with unique names, descriptions, and object schemas', () => {
    expect(AGENT_TOOLS).toHaveLength(7);
    expect(AGENT_TOOLS.map((t) => t.name)).toEqual([
      'list_tasks',
      'create_task',
      'complete_task',
      'list_attention_items',
      'get_coding_stats',
      'list_recent_important_emails',
      'search_emails'
    ]);
    expect(new Set(AGENT_TOOLS.map((t) => t.name)).size).toBe(7);
    for (const t of AGENT_TOOLS) {
      expect(t.description.length).toBeGreaterThan(10);
      expect(t.parameters).toMatchObject({ type: 'object' });
      expect(typeof t.execute).toBe('function');
    }
  });
});

describe('list_tasks', () => {
  test('returns compact summaries of open tasks, tenant-scoped, soonest due first', async () => {
    const idA = new Types.ObjectId();
    const idB = new Types.ObjectId();
    const dueSoon = new Date('2026-09-18T09:30:00.000Z');
    const dueLater = new Date('2026-09-20T17:00:00.000Z');
    const chain = queryChain([
      // Extra fields (description, tenantId) must be dropped — every byte
      // of a tool result becomes LLM context.
      {
        _id: idA,
        title: 'Ship chat tests',
        dueAt: dueSoon,
        source: 'manual',
        description: 'a long description that must not reach the model'
      },
      { _id: idB, title: 'Review PR', dueAt: dueLater, source: 'github' }
    ]);
    taskFind.mockReturnValueOnce(chain);

    const result = (await tool('list_tasks').execute({}, actor)) as Array<{
      id: string;
      title: string;
      dueAt: Date;
      source: string;
    }>;

    expect(taskFind).toHaveBeenCalledWith({ tenantId: 'tenant-1', status: 'open' });
    expect(chain.sort).toHaveBeenCalledWith({ dueAt: 1 });
    expect(chain.limit).toHaveBeenCalledWith(20);
    expect(result).toEqual([
      { id: idA.toString(), title: 'Ship chat tests', dueAt: dueSoon, source: 'manual' },
      { id: idB.toString(), title: 'Review PR', dueAt: dueLater, source: 'github' }
    ]);
  });

  test('passes a requested status through to the query', async () => {
    taskFind.mockReturnValueOnce(queryChain([]));

    await tool('list_tasks').execute({ status: 'completed' }, actor);

    expect(taskFind).toHaveBeenCalledWith({ tenantId: 'tenant-1', status: 'completed' });
  });

  test('rejects invalid args so the loop can feed the error back to the model', async () => {
    await expect(tool('list_tasks').execute({ status: 'done' }, actor)).rejects.toThrow();
    expect(taskFind).not.toHaveBeenCalled();
  });
});

describe('create_task', () => {
  test('delegates to createManualTask with tenant + user ids and trimmed args', async () => {
    const id = new Types.ObjectId();
    const dueAt = '2026-09-20T17:00:00.000Z';
    createManualTask.mockResolvedValueOnce({
      _id: id,
      title: 'Ship chat tests',
      dueAt: new Date(dueAt)
    });

    const result = await tool('create_task').execute(
      { title: '  Ship chat tests  ', dueAt },
      actor
    );

    // Delegation (not a direct Task insert) is what makes agent-created
    // tasks inherit externalId / audit-event / outbox wiring.
    expect(createManualTask).toHaveBeenCalledTimes(1);
    expect(createManualTask).toHaveBeenCalledWith(
      { tenantId: 'tenant-1', userId: 'user-1' },
      { title: 'Ship chat tests', dueAt }
    );
    expect(result).toEqual({ id: id.toString(), title: 'Ship chat tests', dueAt: new Date(dueAt) });
  });

  test('rejects a missing title or a non-ISO dueAt before any task is created', async () => {
    await expect(tool('create_task').execute({ dueAt: '2026-09-20T17:00:00.000Z' }, actor)).rejects.toThrow();
    await expect(tool('create_task').execute({ title: 'No due date' }, actor)).rejects.toThrow();
    await expect(
      tool('create_task').execute({ title: 'Bad date', dueAt: 'tomorrow' }, actor)
    ).rejects.toThrow();
    expect(createManualTask).not.toHaveBeenCalled();
  });
});

describe('complete_task', () => {
  test('rejects a missing taskId before touching the database', async () => {
    await expect(tool('complete_task').execute({}, actor)).rejects.toThrow();
    expect(taskFindOneAndUpdate).not.toHaveBeenCalled();
  });

  test('answers a non-ObjectId id with a friendly string, without querying', async () => {
    const result = await tool('complete_task').execute({ taskId: 'not-an-id' }, actor);

    expect(result).toBe('Task not found: "not-an-id" is not a valid task id');
    expect(taskFindOneAndUpdate).not.toHaveBeenCalled();
  });

  test('scopes the update to the tenant and reports a miss as not found', async () => {
    taskFindOneAndUpdate.mockReturnValueOnce(queryChain(null));
    const id = new Types.ObjectId().toString();

    const result = await tool('complete_task').execute({ taskId: id }, actor);

    expect(taskFindOneAndUpdate).toHaveBeenCalledWith(
      { tenantId: 'tenant-1', _id: id },
      { status: 'completed' },
      { new: true }
    );
    expect(result).toBe(`Task not found: no task with id ${id} for this account`);
  });

  test('returns the completed task summary on success', async () => {
    const id = new Types.ObjectId();
    taskFindOneAndUpdate.mockReturnValueOnce(
      queryChain({ _id: id, title: 'Ship chat tests', status: 'completed' })
    );

    const result = await tool('complete_task').execute({ taskId: id.toString() }, actor);

    expect(result).toEqual({ id: id.toString(), title: 'Ship chat tests', status: 'completed' });
  });
});

describe('list_attention_items', () => {
  test('returns severity/reason summaries for active items, tenant-scoped', async () => {
    const chain = queryChain([
      {
        severity: 'critical',
        reason: 'Task overdue by 3 days',
        tenantId: 'tenant-1',
        status: 'active'
      },
      { severity: 'warning', reason: 'Codeforces streak at risk', dismissedAt: null }
    ]);
    attentionFind.mockReturnValueOnce(chain);

    const result = (await tool('list_attention_items').execute({}, actor)) as Array<{
      severity: string;
      reason: string;
    }>;

    expect(attentionFind).toHaveBeenCalledWith({ tenantId: 'tenant-1', status: 'active' });
    expect(chain.sort).toHaveBeenCalledWith({ priority: 1, createdAt: -1 });
    expect(chain.limit).toHaveBeenCalledWith(20);
    expect(result).toEqual([
      { severity: 'critical', reason: 'Task overdue by 3 days' },
      { severity: 'warning', reason: 'Codeforces streak at risk' }
    ]);
  });
});

describe('get_coding_stats', () => {
  test('reports every provider as not connected when no credentials or handles exist', async () => {
    const result = (await tool('get_coding_stats').execute({}, actor)) as Record<string, unknown>;

    expect(credentialFindOne).toHaveBeenCalledWith({ tenantId: 'tenant-1', provider: 'github' });
    expect(settingFindOne).toHaveBeenCalledWith({ tenantId: 'tenant-1', provider: 'codeforces' });
    expect(settingFindOne).toHaveBeenCalledWith({ tenantId: 'tenant-1', provider: 'leetcode' });
    expect(result).toEqual({
      github: 'not connected',
      codeforces: 'not connected',
      leetcode: 'not connected'
    });
    expect(decryptSecret).not.toHaveBeenCalled();
    expect(fetchUserInfo).not.toHaveBeenCalled();
    expect(fetchContestRanking).not.toHaveBeenCalled();
  });

  test('decrypts the stored GitHub token and summarizes contributions', async () => {
    credentialFindOne.mockReturnValueOnce(queryChain({ ciphertext: 'c1', iv: 'i1', tag: 't1' }));

    const result = (await tool('get_coding_stats').execute({}, actor)) as Record<string, unknown>;

    // The encrypted envelope is decrypted with the env key — plaintext
    // tokens never live in the database.
    expect(decryptSecret).toHaveBeenCalledWith(
      { ciphertext: 'c1', iv: 'i1', tag: 't1' },
      expect.any(String)
    );
    expect(fetchAuthenticatedUserLogin).toHaveBeenCalledWith('decrypted-token');
    expect(fetchContributionStats).toHaveBeenCalledWith('decrypted-token', 'octocat');
    expect(result.github).toEqual({
      username: 'octocat',
      totalContributions: 120,
      totalCommits: 80,
      totalIssues: 10,
      totalPullRequests: 25,
      totalRepositories: 7
    });
  });

  test('contains a GitHub failure to an error string without skipping the other providers', async () => {
    credentialFindOne.mockReturnValueOnce(queryChain({ ciphertext: 'c1', iv: 'i1', tag: 't1' }));
    fetchAuthenticatedUserLogin.mockRejectedValueOnce(new Error('GitHub down'));

    const result = (await tool('get_coding_stats').execute({}, actor)) as Record<string, unknown>;

    expect(result.github).toBe('error: GitHub down');
    expect(result.codeforces).toBe('not connected');
    expect(result.leetcode).toBe('not connected');
  });

  test('summarizes a connected Codeforces handle with live rating overrides', async () => {
    settingFindOne.mockReturnValueOnce(queryChain({ config: { handle: 'tourist' } }));

    const result = (await tool('get_coding_stats').execute({}, actor)) as Record<string, unknown>;

    expect(fetchUserInfo).toHaveBeenCalledWith('tourist');
    expect(fetchRatingHistory).toHaveBeenCalledWith('tourist');
    expect(fetchSubmissions).toHaveBeenCalledWith('tourist', 1000);
    expect(computeCodeforcesStats).toHaveBeenCalledWith([], []);
    expect(result.codeforces).toEqual({
      handle: 'tourist',
      currentRating: 2100, // overridden by live userInfo.rating
      maxRating: 2300, // overridden by live userInfo.maxRating
      rank: 'master',
      contestCount: 5,
      solvedTotal: 150,
      acStreak: 3
    });
  });

  test('summarizes a connected LeetCode handle, defaulting missing profile fields', async () => {
    settingFindOne
      .mockReturnValueOnce(queryChain(null)) // codeforces: not connected
      .mockReturnValueOnce(queryChain({ config: { handle: 'ethan' } })); // leetcode
    fetchMatchedUser.mockResolvedValueOnce({}); // no submitStatsGlobal / userCalendar

    const result = (await tool('get_coding_stats').execute({}, actor)) as Record<string, unknown>;

    expect(fetchContestRanking).toHaveBeenCalledWith('ethan');
    expect(fetchContestHistory).toHaveBeenCalledWith('ethan');
    expect(fetchMatchedUser).toHaveBeenCalledWith('ethan');
    expect(computeLeetcodeStats).toHaveBeenCalledWith([], [], { ranking: 1500 }, null);
    expect(result.leetcode).toEqual({
      handle: 'ethan',
      currentRating: 1600,
      maxRating: 1700,
      contestCount: 8,
      solvedByDifficulty: { easy: 50 },
      totalActiveDays: 40
    });
    expect(result.codeforces).toBe('not connected');
  });
});

describe('list_recent_important_emails', () => {
  test('returns unacknowledged important emails newest first, tenant-scoped, max 10', async () => {
    const newer = new Date('2026-09-17T08:00:00.000Z');
    const older = new Date('2026-09-16T08:00:00.000Z');
    const chain = queryChain([
      { sender: 'boss@corp.com', subject: 'Q3 review', receivedAt: newer, body: 'dropped' },
      { sender: 'hr@corp.com', subject: 'Benefits', receivedAt: older }
    ]);
    emailFind.mockReturnValueOnce(chain);

    const result = (await tool('list_recent_important_emails').execute({}, actor)) as Array<{
      sender: string;
      subject: string;
      receivedAt: Date;
    }>;

    expect(emailFind).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      classification: 'IMPORTANT',
      acknowledgedAt: null
    });
    expect(chain.sort).toHaveBeenCalledWith({ receivedAt: -1 });
    expect(chain.limit).toHaveBeenCalledWith(10);
    expect(result).toEqual([
      { sender: 'boss@corp.com', subject: 'Q3 review', receivedAt: newer },
      { sender: 'hr@corp.com', subject: 'Benefits', receivedAt: older }
    ]);
  });
});

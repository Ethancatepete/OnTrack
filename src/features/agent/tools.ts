import { Types } from 'mongoose';
import { z } from 'zod';
import type { Actor } from '@/lib/auth/authorization';
import { Task } from '@/models/task';
import { AttentionItem } from '@/models/attention-item';
import { Email } from '@/models/email';
import { IntegrationCredential } from '@/models/integration-credential';
import { IntegrationSetting } from '@/models/integration-setting';
import { createManualTask } from '@/features/tasks/create-manual-task';
import { loadEnv } from '@/lib/env';
import { decryptSecret, type EncryptedSecret } from '@/lib/crypto/secrets';
import { fetchAuthenticatedUserLogin } from '@/connectors/github/client';
import { fetchContributionStats } from '@/connectors/github/contributions';
import { fetchUserInfo, fetchRatingHistory, fetchSubmissions } from '@/connectors/codeforces/client';
import { computeStats as computeCodeforcesStats } from '@/connectors/codeforces/stats';
import {
  fetchContestRanking,
  fetchContestHistory,
  fetchMatchedUser
} from '@/connectors/leetcode/client';
import { computeStats as computeLeetcodeStats } from '@/connectors/leetcode/stats';
import { embed } from '@/features/rag/embedder';
import { queryEmails } from '@/features/rag/chroma-client';
import type { AgentTool } from './agent-types';

/**
 * The v1 tool registry. Tools never return raw documents — always compact
 * summaries, because every byte of a tool result becomes LLM context.
 * All queries are scoped by the actor's tenantId.
 * Args are validated with zod inside each execute; a thrown validation error
 * is caught by the agent loop and fed back to the model as an error result.
 */

const listTasksArgs = z.object({
  status: z.enum(['open', 'completed']).optional()
});

const createTaskArgs = z.object({
  title: z.string().trim().min(1).max(200),
  dueAt: z.string().datetime()
});

const completeTaskArgs = z.object({
  taskId: z.string().min(1)
});

const noArgs = z.object({});

const listTasks: AgentTool = {
  name: 'list_tasks',
  description: "List the user's tasks, soonest due first. Returns up to 20 tasks as {id, title, dueAt, source}.",
  parameters: {
    type: 'object',
    properties: {
      status: {
        type: 'string',
        enum: ['open', 'completed'],
        description: "Task status to list — 'open' by default, 'completed' for finished tasks."
      }
    }
  },
  execute: async (rawArgs, actor) => {
    const args = listTasksArgs.parse(rawArgs);
    const tasks = await Task.find({ tenantId: actor.tenantId, status: args.status ?? 'open' })
      .sort({ dueAt: 1 })
      .limit(20)
      .lean();
    return tasks.map((t) => ({ id: t._id.toString(), title: t.title, dueAt: t.dueAt, source: t.source }));
  }
};

const createTask: AgentTool = {
  name: 'create_task',
  description: "Create a new task for the user. Returns the created task's id.",
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short task title (1-200 chars).' },
      dueAt: { type: 'string', description: 'Due date/time as an ISO 8601 string, e.g. 2026-09-20T17:00:00.000Z.' }
    },
    required: ['title', 'dueAt']
  },
  execute: async (rawArgs, actor) => {
    const args = createTaskArgs.parse(rawArgs);
    // Reuses the manual-task flow so the task inherits externalId, audit-event,
    // and outbox-event wiring that every other task creation path has.
    const task = await createManualTask({ tenantId: actor.tenantId, userId: actor.userId }, args);
    return { id: task._id.toString(), title: task.title, dueAt: task.dueAt };
  }
};

const completeTask: AgentTool = {
  name: 'complete_task',
  description: "Mark one of the user's tasks as completed, by task id.",
  parameters: {
    type: 'object',
    properties: {
      taskId: { type: 'string', description: 'The id of the task to complete (from list_tasks).' }
    },
    required: ['taskId']
  },
  execute: async (rawArgs, actor) => {
    const args = completeTaskArgs.parse(rawArgs);
    if (!Types.ObjectId.isValid(args.taskId)) {
      return `Task not found: "${args.taskId}" is not a valid task id`;
    }
    const updated = await Task.findOneAndUpdate(
      { tenantId: actor.tenantId, _id: args.taskId },
      { status: 'completed' },
      { new: true }
    ).lean();
    if (!updated) return `Task not found: no task with id ${args.taskId} for this account`;
    return { id: updated._id.toString(), title: updated.title, status: updated.status };
  }
};

const listAttentionItems: AgentTool = {
  name: 'list_attention_items',
  description: "List the user's active attention items (overdue tasks, streaks at risk, stale sources). Returns up to 20 as {severity, reason}.",
  parameters: { type: 'object', properties: {} },
  execute: async (rawArgs, actor) => {
    noArgs.parse(rawArgs);
    const items = await AttentionItem.find({ tenantId: actor.tenantId, status: 'active' })
      .sort({ priority: 1, createdAt: -1 })
      .limit(20)
      .lean();
    return items.map((i) => ({ severity: i.severity, reason: i.reason }));
  }
};

const getCodingStats: AgentTool = {
  name: 'get_coding_stats',
  description:
    "Get the user's coding statistics for connected providers: GitHub contributions, Codeforces rating/solved, LeetCode rating/solved. Providers that are not connected are reported as 'not connected'.",
  parameters: { type: 'object', properties: {} },
  execute: async (rawArgs, actor) => {
    noArgs.parse(rawArgs);
    const summary: Record<string, unknown> = {};

    // GitHub — connected via an encrypted token (IntegrationCredential).
    const githubCred = await IntegrationCredential.findOne({
      tenantId: actor.tenantId,
      provider: 'github'
    }).lean();
    if (!githubCred) {
      summary.github = 'not connected';
    } else {
      try {
        const token = decryptSecret(
          { ciphertext: githubCred.ciphertext, iv: githubCred.iv, tag: githubCred.tag } satisfies EncryptedSecret,
          loadEnv().ENCRYPTION_KEY
        );
        const username = await fetchAuthenticatedUserLogin(token);
        const stats = await fetchContributionStats(token, username);
        summary.github = {
          username,
          totalContributions: stats.totalContributions,
          totalCommits: stats.totalCommits,
          totalIssues: stats.totalIssues,
          totalPullRequests: stats.totalPullRequests,
          totalRepositories: stats.totalRepositories
        };
      } catch (error) {
        summary.github = `error: ${error instanceof Error ? error.message : 'unknown error'}`;
      }
    }

    // Codeforces / LeetCode — public APIs keyed by a handle stored in
    // IntegrationSetting (no credential needed), same as their dashboard routes.
    const cfSetting = await IntegrationSetting.findOne({
      tenantId: actor.tenantId,
      provider: 'codeforces'
    }).lean();
    const cfHandle = cfSetting?.config?.handle;
    if (!cfHandle) {
      summary.codeforces = 'not connected';
    } else {
      try {
        const [userInfo, history, submissions] = await Promise.all([
          fetchUserInfo(cfHandle),
          fetchRatingHistory(cfHandle),
          fetchSubmissions(cfHandle, 1000)
        ]);
        const stats = computeCodeforcesStats(history, submissions);
        stats.rank = userInfo.rank ?? null;
        if (userInfo.maxRating !== undefined) stats.maxRating = userInfo.maxRating;
        if (userInfo.rating !== undefined) stats.currentRating = userInfo.rating;
        summary.codeforces = {
          handle: cfHandle,
          currentRating: stats.currentRating,
          maxRating: stats.maxRating,
          rank: stats.rank,
          contestCount: stats.contestCount,
          solvedTotal: stats.solvedTotal,
          acStreak: stats.acStreak
        };
      } catch (error) {
        summary.codeforces = `error: ${error instanceof Error ? error.message : 'unknown error'}`;
      }
    }

    const lcSetting = await IntegrationSetting.findOne({
      tenantId: actor.tenantId,
      provider: 'leetcode'
    }).lean();
    const lcHandle = lcSetting?.config?.handle;
    if (!lcHandle) {
      summary.leetcode = 'not connected';
    } else {
      try {
        const [ranking, history, matchedUser] = await Promise.all([
          fetchContestRanking(lcHandle),
          fetchContestHistory(lcHandle),
          fetchMatchedUser(lcHandle)
        ]);
        const stats = computeLeetcodeStats(
          history,
          matchedUser?.submitStatsGlobal?.acSubmissionNum ?? [],
          ranking,
          matchedUser?.userCalendar?.totalActiveDays ?? null
        );
        summary.leetcode = {
          handle: lcHandle,
          currentRating: stats.currentRating,
          maxRating: stats.maxRating,
          contestCount: stats.contestCount,
          solvedByDifficulty: stats.solvedByDifficulty,
          totalActiveDays: stats.totalActiveDays
        };
      } catch (error) {
        summary.leetcode = `error: ${error instanceof Error ? error.message : 'unknown error'}`;
      }
    }

    return summary;
  }
};

const listRecentImportantEmails: AgentTool = {
  name: 'list_recent_important_emails',
  description:
    "List the user's unacknowledged important emails, newest first. Returns up to 10 as {sender, subject, receivedAt}.",
  parameters: { type: 'object', properties: {} },
  execute: async (rawArgs, actor) => {
    noArgs.parse(rawArgs);
    const emails = await Email.find({
      tenantId: actor.tenantId,
      classification: 'IMPORTANT',
      acknowledgedAt: null
    })
      .sort({ receivedAt: -1 })
      .limit(10)
      .lean();
    return emails.map((e) => ({ sender: e.sender, subject: e.subject, receivedAt: e.receivedAt }));
  }
};

const searchEmailsArgs = z.object({
  query: z.string().trim().min(1)
});

/** First 200 chars of a Chroma document's body — everything after the
 * subject line the document was built from, whitespace-normalized. */
function excerptAfterSubject(document: string, subject: string): string {
  const prefix = `${subject}\n\n`;
  const body = document.startsWith(prefix) ? document.slice(prefix.length) : '';
  return body.replace(/\s+/g, ' ').trim().slice(0, 200);
}

const searchEmails: AgentTool = {
  name: 'search_emails',
  description:
    "Semantic search over the user's stored email bodies — matching by meaning, not keywords. Use for questions like 'what did the professor say about the deadline?'. Returns up to 5 matches as {subject, sender, receivedAt, excerpt}.",
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        minLength: 1,
        description: 'What to look for in the emails, phrased naturally — the query is embedded, not keyword-matched.'
      }
    },
    required: ['query']
  },
  execute: async (rawArgs, actor) => {
    const args = searchEmailsArgs.parse(rawArgs);
    try {
      const [embedding] = await embed([args.query]);
      const matches = await queryEmails(actor.tenantId, embedding, 5);
      return matches.map((m) => ({
        subject: m.metadata.subject,
        sender: m.metadata.sender,
        receivedAt: m.metadata.receivedAt,
        excerpt: excerptAfterSubject(m.document, m.metadata.subject)
      }));
    } catch (error) {
      // Never throw past the tool boundary — the loop turns this string
      // into an error tool result the model can recover from.
      return `Email search unavailable: ${error instanceof Error ? error.message : 'unknown error'}`;
    }
  }
};

export const AGENT_TOOLS: AgentTool[] = [
  listTasks,
  createTask,
  completeTask,
  listAttentionItems,
  getCodingStats,
  listRecentImportantEmails,
  searchEmails
];

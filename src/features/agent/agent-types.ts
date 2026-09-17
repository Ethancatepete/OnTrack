import type { Actor } from '@/lib/auth/authorization';

/**
 * One capability the agent can invoke. `parameters` is a JSON Schema object
 * describing the args (sent verbatim to the LLM API as the function's
 * `parameters` field); `execute` runs against tenant-scoped data using the
 * authenticated actor, so tools never see another tenant's rows.
 * Tools return compact, serializable summaries — never raw Mongoose documents.
 */
export type AgentTool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema object passed to the LLM API
  execute: (args: Record<string, unknown>, actor: Actor) => Promise<unknown>;
};

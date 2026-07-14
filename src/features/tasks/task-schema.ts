import { z } from 'zod';

export const createManualTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  dueAt: z.string().datetime(),
  sourceUrl: z.string().url().optional(),
  notes: z.string().max(2000).optional()
});

export type CreateManualTaskInput = z.infer<typeof createManualTaskSchema>;
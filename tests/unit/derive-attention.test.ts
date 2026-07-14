import { describe, expect, test } from 'vitest';
import { deriveTaskAttention } from '@/features/attention/derive-attention';

const task = (overrides: Partial<{ title: string; status: string; dueAt: Date; _id: { toString(): string } }> = {}) => ({
  title: 'Homework',
  status: 'open',
  dueAt: new Date('2030-01-01T09:00:00Z'),
  _id: { toString: () => 'task-1' },
  ...overrides
});

describe('deriveTaskAttention', () => {
  test('classifies an unfinished past-due task as overdue', () => {
    expect(deriveTaskAttention(task(), new Date('2030-01-01T10:00:00Z'))).toMatchObject({ severity: 'overdue', priority: 1 });
  });

  test('classifies a task due within six hours as urgent', () => {
    expect(deriveTaskAttention(task({ dueAt: new Date('2030-01-01T15:00:00Z') }), new Date('2030-01-01T10:00:00Z'))).toMatchObject({ severity: 'urgent-due', priority: 2 });
  });

  test('classifies a task due within three days as near-due', () => {
    expect(deriveTaskAttention(task({ dueAt: new Date('2030-01-03T00:00:00Z') }), new Date('2030-01-01T10:00:00Z'))).toMatchObject({ severity: 'near-due', priority: 3 });
  });

  test('returns null for tasks more than three days away', () => {
    expect(deriveTaskAttention(task({ dueAt: new Date('2030-02-01T00:00:00Z') }), new Date('2030-01-01T10:00:00Z'))).toBeNull();
  });

  test('returns null for completed tasks even when overdue', () => {
    expect(deriveTaskAttention(task({ status: 'completed' }), new Date('2030-01-01T10:00:00Z'))).toBeNull();
  });

  test('produces distinct dedupe keys per severity for the same task', () => {
    const overdue = deriveTaskAttention(task({ dueAt: new Date('2030-01-01T08:00:00Z') }), new Date('2030-01-01T10:00:00Z'));
    const urgent = deriveTaskAttention(task({ dueAt: new Date('2030-01-01T15:00:00Z') }), new Date('2030-01-01T10:00:00Z'));
    expect(overdue?.dedupeKey).not.toBe(urgent?.dedupeKey);
  });
});
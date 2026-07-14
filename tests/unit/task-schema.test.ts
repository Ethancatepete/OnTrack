import { describe, expect, test } from 'vitest';
import { createManualTaskSchema } from '@/features/tasks/task-schema';

describe('createManualTaskSchema', () => {
  test('accepts a future manual task with a valid source URL', () => {
    expect(
      createManualTaskSchema.parse({
        title: 'Algorithms homework',
        dueAt: '2030-01-15T12:00:00.000Z',
        sourceUrl: 'https://canvas.example.edu/courses/1'
      })
    ).toMatchObject({ title: 'Algorithms homework' });
  });

  test('rejects an empty task title', () => {
    expect(() => createManualTaskSchema.parse({ title: '', dueAt: '2030-01-15T12:00:00.000Z' })).toThrow();
  });

  test('rejects an invalid ISO datetime', () => {
    expect(() => createManualTaskSchema.parse({ title: 'Homework', dueAt: 'tomorrow' })).toThrow();
  });

  test('rejects an invalid source URL', () => {
    expect(() =>
      createManualTaskSchema.parse({ title: 'Homework', dueAt: '2030-01-15T12:00:00.000Z', sourceUrl: 'not a url' })
    ).toThrow();
  });
});
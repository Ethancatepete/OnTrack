import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { AttentionList } from '@/components/attention/attention-list';

describe('AttentionList', () => {
  test('renders the empty state when no items are provided', () => {
    render(<AttentionList items={[]} />);
    expect(screen.getByText('Nothing needs attention right now.')).toBeInTheDocument();
  });

  test('renders severity labels and priority for each item', () => {
    render(
      <AttentionList
        items={[
          { _id: '1', severity: 'overdue', priority: 1, reason: 'Homework is overdue', status: 'active' },
          { _id: '2', severity: 'near-due', priority: 3, reason: 'Reading due soon', status: 'active' }
        ]}
      />
    );
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('Approaching')).toBeInTheDocument();
    expect(screen.getByText('priority 1')).toBeInTheDocument();
    expect(screen.getByText('priority 3')).toBeInTheDocument();
  });

  test('renders item reasons as accessible text', () => {
    render(
      <AttentionList
        items={[{ _id: 'a', severity: 'urgent-due', priority: 2, reason: 'Submit assignment in 4 hours', status: 'active' }]}
      />
    );
    expect(screen.getByText('Submit assignment in 4 hours')).toBeInTheDocument();
  });
});
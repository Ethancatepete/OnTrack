import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { NotificationList } from '@/components/notifications/notification-list';

describe('NotificationList', () => {
  test('renders the empty state when no notifications are provided', () => {
    render(<NotificationList initialNotifications={[]} />);
    expect(screen.getByText('Inbox is empty.')).toBeInTheDocument();
  });

  test('renders kind, message, and acknowledge button for new items', () => {
    render(
      <NotificationList
        initialNotifications={[
          {
            _id: 'n1',
            kind: 'overdue',
            message: 'Homework is overdue',
            status: 'new',
            createdAt: new Date('2030-01-01T10:00:00.000Z').toISOString()
          }
        ]}
      />
    );
    expect(screen.getByText('Homework is overdue')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Acknowledge' })).toBeInTheDocument();
  });

  test('hides acknowledged notifications from the list', () => {
    render(
      <NotificationList
        initialNotifications={[
          {
            _id: 'n2',
            kind: 'overdue',
            message: 'Done',
            status: 'acknowledged',
            createdAt: new Date('2030-01-01T10:00:00.000Z').toISOString()
          }
        ]}
      />
    );
    expect(screen.queryByText('Done')).not.toBeInTheDocument();
    expect(screen.getByText('Inbox is empty.')).toBeInTheDocument();
  });
});
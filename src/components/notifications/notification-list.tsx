'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type NotificationView = {
  _id: string;
  kind: string;
  message: string;
  status: string;
  createdAt: string;
};

export function NotificationList({ initialNotifications }: { initialNotifications: NotificationView[] }) {
  const [notifications, setNotifications] = useState(initialNotifications);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function acknowledge(id: string) {
    setPendingId(id);
    try {
      const response = await fetch(`/api/notifications/${id}/acknowledge`, { method: 'POST' });
      if (!response.ok) throw new Error('Acknowledge failed');
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, status: 'acknowledged' } : n))
      );
    } finally {
      setPendingId(null);
    }
  }

  const visible = notifications.filter((n) => n.status !== 'acknowledged');
  if (visible.length === 0) {
    return (
      <Card className="p-6 text-center">
        <p className="text-sm text-ash">Inbox is empty.</p>
      </Card>
    );
  }

  return (
    <ul aria-label="Notifications" className="flex flex-col gap-2">
      {visible.map((notification) => {
        const acknowledged = notification.status === 'acknowledged';
        return (
          <li key={notification._id} data-status={notification.status}>
            <Card interactive className="flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-bronze">
                  {notification.kind}
                </span>
                <time className="font-mono text-xs text-ash" dateTime={notification.createdAt}>
                  {new Date(notification.createdAt).toLocaleString()}
                </time>
              </div>
              <p className="text-sm text-bone">{notification.message}</p>
              <button
                type="button"
                onClick={() => acknowledge(notification._id)}
                disabled={acknowledged || pendingId === notification._id}
                className={cn(
                  'self-start cursor-pointer rounded-md border border-[var(--border-subtle)]',
                  'px-3 py-1.5 text-xs font-medium text-ash transition-colors duration-150',
                  'hover:border-bone/30 hover:text-bone',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood'
                )}
              >
                {acknowledged ? 'Acknowledged' : pendingId === notification._id ? 'Saving…' : 'Acknowledge'}
              </button>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

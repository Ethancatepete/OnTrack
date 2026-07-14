'use client';

import { useState } from 'react';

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
    return <p className="text-sm text-slate-600">Inbox is empty.</p>;
  }

  return (
    <ul aria-label="Notifications" className="flex flex-col gap-2">
      {visible.map((notification) => {
        const acknowledged = notification.status === 'acknowledged';
        return (
          <li
            key={notification._id}
            className="flex flex-col gap-2 rounded border border-slate-200 bg-white p-3 shadow-sm"
            data-status={notification.status}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-700">
                {notification.kind}
              </span>
              <time className="text-xs text-slate-500" dateTime={notification.createdAt}>
                {new Date(notification.createdAt).toLocaleString()}
              </time>
            </div>
            <p className="text-sm text-slate-900">{notification.message}</p>
            <button
              type="button"
              onClick={() => acknowledge(notification._id)}
              disabled={acknowledged || pendingId === notification._id}
              className="self-start rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {acknowledged ? 'Acknowledged' : 'Acknowledge'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
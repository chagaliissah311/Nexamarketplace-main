"use client";

import { useEffect, useState } from 'react';
import { Bell, ExternalLink, X } from 'lucide-react';
import Link from 'next/link';

type NotificationItem = {
  id: string;
  title?: string;
  body?: string;
  message?: string;
  link?: string | null;
  read?: boolean;
  isRead?: boolean;
  createdAt?: string;
};

export default function NotificationBell() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);

  const refreshNotifications = async () => {
    try {
      const res = await fetch('/api/notifications/list', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const nextItems: NotificationItem[] = Array.isArray(data.notifications) ? data.notifications : [];
      const unreadItems = nextItems.filter((item) => !item.read && !item.isRead);
      setItems(nextItems);
      setCount(unreadItems.length);
    } catch {
      // Silent fallback because SSE handles live updates.
    }
  };

  useEffect(() => {
    refreshNotifications();

    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/notifications/stream');
    } catch {
      return;
    }

    es.addEventListener('notification', (event) => {
      try {
        const data = JSON.parse(event.data) as NotificationItem;
        setItems((prev) => [data, ...prev]);
        if (!data.read && !data.isRead) {
          setCount((current) => current + 1);
        }
      } catch {
        // Ignore malformed message payloads.
      }
    });

    return () => {
      try {
        es?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  const unreadItems = items.filter((item) => !item.read && !item.isRead);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="relative inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 transition-colors"
        aria-label="Open notifications"
      >
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute -top-1 left-4 min-w-[18px] rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-semibold text-white">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[320px] rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-sm font-semibold text-slate-700">Notifications</span>
            <button type="button" onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">
              <X size={14} />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {unreadItems.length === 0 ? (
              <div className="px-3 py-5 text-sm text-slate-500">No unread alerts right now.</div>
            ) : (
              unreadItems.map((item) => (
                <div key={item.id} className="border-b border-slate-100 px-3 py-3 last:border-b-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{item.title || 'New update'}</p>
                      <p className="mt-1 text-xs text-slate-600">{item.body || item.message || 'No message details'}</p>
                    </div>
                    {item.link && (
                      <a href={item.link} target="_blank" rel="noreferrer" className="mt-1 text-slate-500 hover:text-slate-700">
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                  <div className="mt-2 text-[10px] text-slate-400">
                    {item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Just now'}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-100 px-3 py-2 text-center">
            <Link href="/notifications" className="text-xs font-medium text-slate-600 hover:text-slate-800" onClick={() => setOpen(false)}>
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

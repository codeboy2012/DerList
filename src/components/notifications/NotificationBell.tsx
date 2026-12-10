'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Bell, Loader2 } from 'lucide-react';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificationBellProps {
  initialUnreadCount: number;
}

/**
 * Header bell. The unread count is rendered on the server for the first paint;
 * the panel fetches the latest notifications only when it opens.
 */
export function NotificationBell({ initialUnreadCount }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(initialUnreadCount);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    fetch('/api/notifications')
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { notifications?: NotificationItem[]; unreadCount?: number } | null) => {
        if (cancelled || !data) return;
        setItems(data.notifications ?? []);
        if (typeof data.unreadCount === 'number') setUnread(data.unreadCount);
      })
      .catch(() => {
        /* Keep the panel usable; the full page still works. */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function markRead(item: NotificationItem) {
    if (item.readAt) return;

    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry
      )
    );
    setUnread((count) => Math.max(0, count - 1));

    try {
      await fetch(`/api/notifications/${item.id}`, { method: 'POST' });
    } catch {
      /* The next open reconciles with the server. */
    }
  }

  async function markAllRead() {
    if (markingAll || unread === 0) return;
    setMarkingAll(true);

    try {
      const response = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark-all-read' }),
      });
      if (response.ok) {
        const now = new Date().toISOString();
        setItems((current) => current.map((entry) => ({ ...entry, readAt: entry.readAt ?? now })));
        setUnread(0);
      }
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (!open) setLoading(true);
          setOpen((value) => !value);
        }}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="text-muted-foreground hover:border-border-hover hover:text-foreground focus-visible:ring-accent/40 relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent transition-colors outline-none focus-visible:ring-2"
      >
        <Bell className="h-4 w-4" aria-hidden />
        {unread > 0 && (
          <span className="bg-accent text-accent-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="border-border bg-card absolute top-full right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border shadow-2xl shadow-black/40"
        >
          <div className="border-border flex items-center justify-between gap-3 border-b px-4 py-3">
            <p className="text-foreground text-sm font-semibold">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={markingAll}
                className="text-accent text-[11px] font-medium hover:underline disabled:opacity-50"
              >
                {markingAll ? 'Marking…' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10">
                <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" aria-hidden />
                <span className="text-muted-foreground text-xs">Loading…</span>
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="text-muted-foreground/30 mx-auto h-8 w-8" aria-hidden />
                <p className="text-foreground mt-2 text-xs font-medium">No notifications yet</p>
                <p className="text-muted-foreground mt-1 text-[11px]">
                  Set a price or stock alert on a product.
                </p>
              </div>
            ) : (
              <ul className="divide-border divide-y">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href ?? '/notifications'}
                      onClick={() => void markRead(item)}
                      className="hover:bg-surface flex gap-2.5 px-4 py-3 transition-colors"
                    >
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                          item.readAt ? 'bg-transparent' : 'bg-accent'
                        }`}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="text-foreground block text-xs font-medium">
                          {item.title}
                        </span>
                        {item.body && (
                          <span className="text-muted-foreground mt-0.5 line-clamp-2 block text-[11px] leading-relaxed">
                            {item.body}
                          </span>
                        )}
                        <span className="text-muted-foreground mt-1 block text-[10px]">
                          {new Date(item.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="border-border text-accent hover:bg-surface block border-t px-4 py-2.5 text-center text-xs font-medium transition-colors"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

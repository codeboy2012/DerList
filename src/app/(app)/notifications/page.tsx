import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Bell, BellRing, Check, PackageCheck } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { markAllNotificationsReadAction, markNotificationReadAction } from './actions';

export const metadata: Metadata = {
  title: `Notifications — ${siteConfig.name}`,
};

export default async function NotificationsPage() {
  const user = await requireUser();

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      type: true,
      title: true,
      body: true,
      href: true,
      readAt: true,
      createdAt: true,
    },
  });

  const unreadCount = notifications.filter((notification) => notification.readAt == null).length;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
          <Link href="/dashboard" aria-label="Back to dashboard">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="text-foreground text-xl font-semibold">Notifications</h1>
          <p className="text-muted-foreground text-sm">
            {unreadCount > 0
              ? `${unreadCount} unread ${unreadCount === 1 ? 'notification' : 'notifications'}`
              : 'Price alerts, stock alerts and account news.'}
          </p>
        </div>
        {unreadCount > 0 && (
          <form action={markAllNotificationsReadAction}>
            <Button type="submit" size="sm" variant="secondary" className="gap-1.5">
              <Check className="h-3.5 w-3.5" aria-hidden />
              Mark all read
            </Button>
          </form>
        )}
      </div>

      {notifications.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <Bell className="text-muted-foreground/40 h-10 w-10" aria-hidden />
            <p className="text-foreground text-sm font-medium">Nothing yet</p>
            <p className="text-muted-foreground max-w-sm text-xs leading-relaxed">
              Set a target price or a back-in-stock alert on a product. New events appear here.
            </p>
            <Button asChild size="sm" variant="secondary">
              <Link href="/wishlists">Open collections</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {notifications.map((notification) => {
            const unread = notification.readAt == null;
            const isStock = notification.type === 'BACK_IN_STOCK';
            const Icon = isStock ? PackageCheck : BellRing;

            return (
              <li key={notification.id}>
                <Card className={unread ? 'border-accent/30 bg-accent/[0.03]' : undefined}>
                  <CardContent className="flex items-start gap-3 p-4">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        isStock ? 'bg-success/10 text-success' : 'bg-accent/10 text-accent'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-foreground text-sm font-medium">{notification.title}</p>
                        {unread && (
                          <Badge variant="accent" className="text-[9px]">
                            New
                          </Badge>
                        )}
                      </div>
                      {notification.body && (
                        <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                          {notification.body}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <span className="text-muted-foreground text-[11px]">
                          {formatDate(notification.createdAt, {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                        {notification.href && (
                          <Link
                            href={notification.href}
                            className="text-accent text-xs font-medium hover:underline"
                          >
                            Open
                          </Link>
                        )}
                      </div>
                    </div>
                    {unread && (
                      <form action={markNotificationReadAction}>
                        <input type="hidden" name="id" value={notification.id} />
                        <Button
                          type="submit"
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground h-7 px-2 text-[11px]"
                          aria-label={`Mark ${notification.title} as read`}
                        >
                          Mark read
                        </Button>
                      </form>
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

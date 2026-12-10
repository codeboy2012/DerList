import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Bell, BellRing, PackageCheck } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { formatDate, formatPrice } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { removeAlertAction } from './actions';

export const metadata: Metadata = {
  title: `Alerts — ${siteConfig.name}`,
};

export default async function AlertsSettingsPage() {
  const user = await requireUser();

  const alerts = await prisma.productAlert.findMany({
    where: { userId: user.id },
    orderBy: [{ active: 'desc' }, { updatedAt: 'desc' }],
    select: {
      id: true,
      targetPrice: true,
      trackPrice: true,
      trackStock: true,
      active: true,
      lastNotifiedAt: true,
      product: {
        select: { id: true, title: true, currency: true, currentPrice: true, image: true },
      },
    },
  });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
          <Link href="/settings" aria-label="Back to settings">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-foreground text-xl font-semibold">Alerts</h1>
          <p className="text-muted-foreground text-sm">
            Price and stock notifications for products you track.
          </p>
        </div>
      </div>

      {alerts.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <Bell className="text-muted-foreground/40 h-10 w-10" aria-hidden />
            <p className="text-foreground text-sm font-medium">No alerts yet</p>
            <p className="text-muted-foreground max-w-sm text-xs leading-relaxed">
              Open a product view and set a target price or a back-in-stock alert.
            </p>
            <Button asChild size="sm" variant="secondary">
              <Link href="/wishlists">Open collections</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {alerts.map((alert) => (
            <li key={alert.id}>
              <Card>
                <CardContent className="flex flex-wrap items-start gap-3 p-4">
                  <span className="bg-surface flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                    {alert.product.image ? (
                      <img
                        src={alert.product.image}
                        alt=""
                        className="h-full w-full object-contain p-1"
                      />
                    ) : (
                      <BellRing className="text-muted-foreground h-4 w-4" aria-hidden />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/${alert.product.id}`}
                      className="text-foreground hover:text-accent line-clamp-2 text-sm font-medium hover:underline"
                    >
                      {alert.product.title}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {alert.active ? (
                        <Badge variant="success" className="text-[9px]">
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="warning" className="text-[9px]">
                          Paused
                        </Badge>
                      )}
                      {alert.trackPrice && (
                        <span className="text-muted-foreground text-[11px]">
                          {alert.targetPrice != null
                            ? `Price at or below ${formatPrice(Number(alert.targetPrice), {
                                currency: alert.product.currency,
                              })}`
                            : 'Price alert (uses your lowest target price)'}
                        </span>
                      )}
                      {alert.trackStock && (
                        <span className="text-muted-foreground inline-flex items-center gap-1 text-[11px]">
                          <PackageCheck className="h-3 w-3" aria-hidden />
                          Back in stock
                        </span>
                      )}
                    </div>
                    {alert.lastNotifiedAt && (
                      <p className="text-muted-foreground mt-1 text-[11px]">
                        Last notified {formatDate(alert.lastNotifiedAt)}
                      </p>
                    )}
                  </div>

                  <form action={removeAlertAction} className="ml-auto">
                    <input type="hidden" name="id" value={alert.id} />
                    <Button type="submit" size="sm" variant="ghost" className="text-xs">
                      Remove
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

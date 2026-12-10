/**
 * Price and stock alerts.
 *
 * An alert belongs to one user and one product. The worker calls
 * `evaluateProductAlerts` after each successful sync. Notifications are
 * written in-app and, when SMTP is configured, also emailed.
 */

import { isEmailConfigured, sendPriceAlertEmail, sendStockAlertEmail } from '@/lib/email';
import { prisma } from '@/lib/prisma';
import { siteConfig } from '@/lib/site-config';
import { dispatchWebhookEvent } from '@/lib/webhooks';

export interface AlertContext {
  /** The newest observed price, or null when the page had no price. */
  price: number | null;
  currency: string;
  /** Stock state before this sync. Null means unknown. */
  previousInStock: boolean | null;
  /** Stock state after this sync. Null means unknown. */
  inStock: boolean | null;
}

export interface AlertEvaluationResult {
  priceNotifications: number;
  stockNotifications: number;
}

/**
 * Pick the price that should trigger an alert.
 *
 * An explicit alert target wins. Otherwise DerList uses the lowest target
 * price the user set on their copies of the product. Null means there is
 * nothing to compare against.
 */
export function selectAlertTargetPrice(
  alertTarget: number | null | undefined,
  itemTargets: Array<number | null | undefined>
): number | null {
  if (alertTarget != null && Number.isFinite(alertTarget) && alertTarget >= 0) {
    return Math.round(alertTarget * 100) / 100;
  }

  const values = itemTargets
    .filter((value): value is number => value != null && Number.isFinite(value) && value >= 0)
    .map((value) => Math.round(value * 100) / 100);

  return values.length > 0 ? Math.min(...values) : null;
}

const NOTIFY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function isRecent(value: Date | null): boolean {
  return value != null && Date.now() - value.getTime() < NOTIFY_COOLDOWN_MS;
}

function money(value: number, currency: string): string {
  return `${currency} ${value.toFixed(2)}`;
}

/**
 * Evaluate every active alert for a product after a sync.
 *
 * Email errors are logged and swallowed: a broken mail server must never turn
 * a successful price refresh into a failed job.
 */
export async function evaluateProductAlerts(
  productId: string,
  context: AlertContext
): Promise<AlertEvaluationResult> {
  const alerts = await prisma.productAlert.findMany({
    where: { productId, active: true },
    select: {
      id: true,
      userId: true,
      targetPrice: true,
      trackPrice: true,
      trackStock: true,
      lastNotifiedAt: true,
      user: { select: { email: true } },
      product: { select: { id: true, title: true, currency: true } },
    },
  });

  if (alerts.length === 0) {
    return { priceNotifications: 0, stockNotifications: 0 };
  }

  const ownerIds = [...new Set(alerts.map((alert) => alert.userId))];
  const items = await prisma.wishlistItem.findMany({
    where: {
      productId,
      archived: false,
      wishlist: { ownerId: { in: ownerIds }, archived: false },
    },
    select: {
      targetPrice: true,
      currency: true,
      wishlist: { select: { ownerId: true } },
    },
  });

  // Only compare amounts in the same currency. A target in another currency
  // must not trigger a false alert.
  const targetsByOwner = new Map<string, Array<{ price: number; currency: string }>>();
  for (const item of items) {
    if (item.targetPrice == null) continue;
    const ownerId = item.wishlist.ownerId;
    const list = targetsByOwner.get(ownerId) ?? [];
    list.push({ price: Number(item.targetPrice), currency: item.currency });
    targetsByOwner.set(ownerId, list);
  }

  let priceNotifications = 0;
  let stockNotifications = 0;

  for (const alert of alerts) {
    const product = alert.product;
    const currency = context.currency || product.currency || 'USD';
    const href = `/products/${product.id}`;
    const productUrl = `${siteConfig.url.replace(/\/$/, '')}${href}`;
    let priceNotified = false;

    // ── Price target ──
    if (alert.trackPrice && context.price != null && !isRecent(alert.lastNotifiedAt)) {
      const target = selectAlertTargetPrice(
        alert.targetPrice != null ? Number(alert.targetPrice) : null,
        (targetsByOwner.get(alert.userId) ?? [])
          .filter((entry) => entry.currency === currency)
          .map((entry) => entry.price)
      );

      if (target != null && context.price <= target) {
        await prisma.notification.create({
          data: {
            userId: alert.userId,
            type: 'PRICE_DROP',
            title: `Price alert: ${product.title}`,
            body: `${money(context.price, currency)} is at or below your ${money(target, currency)} target.`,
            href,
          },
        });
        priceNotifications++;
        priceNotified = true;

        void dispatchWebhookEvent(alert.userId, 'price.target', {
          productId: product.id,
          title: product.title,
          price: context.price,
          target,
          currency,
          href,
        });

        if (isEmailConfigured()) {
          try {
            await sendPriceAlertEmail(
              alert.user.email,
              product.title,
              money(context.price, currency),
              money(target, currency),
              productUrl
            );
          } catch (error) {
            console.error('Price alert email failed:', error);
          }
        }
      }
    }

    // ── Back in stock ──
    if (alert.trackStock && context.previousInStock === false && context.inStock === true) {
      await prisma.notification.create({
        data: {
          userId: alert.userId,
          type: 'BACK_IN_STOCK',
          title: `Back in stock: ${product.title}`,
          body: 'This product is available again at the retailer.',
          href,
        },
      });
      stockNotifications++;

      void dispatchWebhookEvent(alert.userId, 'stock.back', {
        productId: product.id,
        title: product.title,
        currency,
        href,
      });

      if (isEmailConfigured()) {
        try {
          await sendStockAlertEmail(alert.user.email, product.title, productUrl);
        } catch (error) {
          console.error('Stock alert email failed:', error);
        }
      }
    }

    // Only a price notification starts the 24-hour cooldown. A stock event
    // must not hide a price target reached later that day.
    if (priceNotified) {
      await prisma.productAlert.update({
        where: { id: alert.id },
        data: { lastNotifiedAt: new Date() },
      });
    }
  }

  return { priceNotifications, stockNotifications };
}

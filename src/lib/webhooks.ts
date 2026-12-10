import { createHmac, randomBytes } from 'crypto';
import { lookup } from 'dns/promises';
import { request as httpRequest, type IncomingMessage } from 'http';
import { request as httpsRequest } from 'https';
import { prisma } from '@/lib/prisma';
import { parseHttpUrl } from '@/lib/security/url';
import type { WebhookEvent } from '@/lib/webhook-events';

export { WEBHOOK_EVENTS, isWebhookEvent, type WebhookEvent } from '@/lib/webhook-events';

/**
 * Outbound webhooks.
 *
 * A webhook is one HTTPS endpoint owned by one account. Every delivery is
 * signed with HMAC-SHA256 over the raw JSON body. Delivery failures are stored
 * on the webhook for the settings page; they never fail the user's request.
 */

const MAX_WEBHOOKS = 5;
const DELIVERY_TIMEOUT_MS = 5000;
const MAX_ERROR_LENGTH = 300;

export function parseWebhookEvents(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === 'string');
  } catch {
    return [];
  }
}

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}

export function signWebhookBody(secret: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

export function webhookLimit(): number {
  return MAX_WEBHOOKS;
}

function isPrivateAddress(address: string): boolean {
  const value = address.toLowerCase().trim();

  if (value === '0.0.0.0') return true;

  // IPv6 checks must not run on a hostname: "fcbarcelona.com" starts with
  // "fc" but is a normal public host.
  if (value.includes(':')) {
    if (value === '::1' || value === '::') return true;
    if (
      value.startsWith('fc') ||
      value.startsWith('fd') ||
      /^fe[89ab]/.test(value) ||
      /^fe[c-f]/.test(value) ||
      value.startsWith('2001:db8') ||
      value.startsWith('2001:0') ||
      value.startsWith('64:ff9b') ||
      value.startsWith('ff')
    ) {
      return true;
    }
    if (value.startsWith('::ffff:')) {
      const mapped = value.slice(7);
      // Dotted IPv4 can be checked normally. A hex-form mapped address
      // (::ffff:7f00:1) is not parsed here, so reject it instead of risking a
      // loopback bypass.
      return mapped.includes('.') ? isPrivateAddress(mapped) : true;
    }
    // Deprecated IPv4-compatible forms such as ::127.0.0.1 are not public.
    if (value.startsWith('::')) return true;
    return false;
  }

  const parts = value.split('.');
  if (parts.length !== 4) return false;
  const [a, b, c] = parts.map((part) => Number(part));
  if (![a, b, c].every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    return false;
  }

  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;

  return false;
}

interface WebhookTarget {
  url: URL;
  address: string;
  family: number;
}

/**
 * Reject loopback, private, link-local and documentation destinations.
 *
 * The public address is returned so the delivery can pin it with a custom
 * `lookup`. A second DNS answer cannot then switch the request to an internal
 * address between this check and the connection (DNS rebinding).
 */
async function resolvePublicWebhookTarget(raw: string): Promise<WebhookTarget> {
  const url = parseHttpUrl(raw);
  if (!url) throw new Error('Webhook URL must be an absolute http(s) URL.');

  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Webhook URL must be a public address.');
  }

  if (isPrivateAddress(host)) {
    throw new Error('Webhook URL must be a public address.');
  }

  const addresses = await lookup(host, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new Error('Webhook URL must resolve to a public address.');
  }

  return { url, address: addresses[0].address, family: addresses[0].family };
}

export async function assertPublicWebhookUrl(raw: string): Promise<URL> {
  return (await resolvePublicWebhookTarget(raw)).url;
}

/** POST the signed body to the checked address, with no redirects. */
function postSignedJson(
  target: WebhookTarget,
  headers: Record<string, string>,
  body: string
): Promise<number> {
  return new Promise((resolve, reject) => {
    const secure = target.url.protocol === 'https:';
    const options = {
      protocol: target.url.protocol,
      hostname: target.url.hostname,
      port: target.url.port || (secure ? 443 : 80),
      path: `${target.url.pathname}${target.url.search}`,
      method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
      timeout: DELIVERY_TIMEOUT_MS,
      // Pin the address that passed the public check. Node still verifies the
      // TLS certificate against `hostname`.
      lookup: (
        _hostname: string,
        options: { all?: boolean },
        callback: (
          error: NodeJS.ErrnoException | null,
          address: string | Array<{ address: string; family: number }>,
          family?: number
        ) => void
      ) => {
        if (options.all) {
          callback(null, [{ address: target.address, family: target.family }]);
        } else {
          callback(null, target.address, target.family);
        }
      },
    };

    const onResponse = (response: IncomingMessage) => {
      response.resume();
      response.on('end', () => resolve(response.statusCode ?? 0));
    };

    const request = secure ? httpsRequest(options, onResponse) : httpRequest(options, onResponse);

    request.on('timeout', () => request.destroy(new Error('Webhook delivery timed out.')));
    request.on('error', reject);
    request.end(body);
  });
}

export interface WebhookRecord {
  id: string;
  url: string;
  secret: string;
}

/**
 * Send one signed delivery and update the webhook's delivery status.
 * Returns a result instead of throwing so callers can report a test failure.
 */
export async function sendWebhook(
  webhook: WebhookRecord,
  event: string,
  payload: unknown
): Promise<{ ok: boolean; error?: string; status?: number }> {
  const body = JSON.stringify({
    event,
    createdAt: new Date().toISOString(),
    data: payload,
  });

  try {
    const target = await resolvePublicWebhookTarget(webhook.url);
    const status = await postSignedJson(
      target,
      {
        'Content-Type': 'application/json',
        'User-Agent': 'DerList-Webhook/1.0',
        'X-DerList-Event': event,
        'X-DerList-Signature': signWebhookBody(webhook.secret, body),
      },
      body
    );

    if (status < 200 || status >= 300) {
      const error = `HTTP ${status}`;
      await prisma.webhook
        .update({
          where: { id: webhook.id },
          data: { lastError: error, lastDeliveryAt: new Date() },
        })
        .catch(() => undefined);
      return { ok: false, error, status };
    }

    await prisma.webhook
      .update({
        where: { id: webhook.id },
        data: { lastError: null, lastDeliveryAt: new Date() },
      })
      .catch(() => undefined);

    return { ok: true, status };
  } catch (error) {
    const message = (error instanceof Error ? error.message : 'Delivery failed.').slice(
      0,
      MAX_ERROR_LENGTH
    );
    await prisma.webhook
      .update({
        where: { id: webhook.id },
        data: { lastError: message, lastDeliveryAt: new Date() },
      })
      .catch(() => undefined);
    return { ok: false, error: message };
  }
}

/**
 * Deliver an event to every active webhook for one account that subscribes to
 * it. Never throws: webhooks are a side channel, not part of the write path.
 */
export async function dispatchWebhookEvent(
  userId: string,
  event: WebhookEvent,
  payload: unknown
): Promise<void> {
  try {
    const hooks = await prisma.webhook.findMany({
      where: { userId, active: true },
      select: { id: true, url: true, secret: true, events: true },
    });

    const matching = hooks.filter((hook) => parseWebhookEvents(hook.events).includes(event));
    await Promise.all(matching.map((hook) => sendWebhook(hook, event, payload)));
  } catch (error) {
    console.error('Webhook dispatch failed:', error);
  }
}

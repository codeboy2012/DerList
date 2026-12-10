/** Webhook events that are safe to reference from client components. */
export const WEBHOOK_EVENTS = [
  {
    id: 'item.created',
    label: 'Product added',
    description: 'A product was added to a collection.',
  },
  {
    id: 'price.target',
    label: 'Target price reached',
    description: 'A tracked product reached your target price.',
  },
  {
    id: 'stock.back',
    label: 'Back in stock',
    description: 'A tracked product came back in stock.',
  },
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number]['id'];

const EVENT_IDS = new Set<string>(WEBHOOK_EVENTS.map((event) => event.id));

export function isWebhookEvent(value: unknown): value is WebhookEvent {
  return typeof value === 'string' && EVENT_IDS.has(value);
}

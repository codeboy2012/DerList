/** A calendar date without a time or timezone, such as a date input value. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Format a date for display.
 *
 * A date-only string is a calendar date, not an instant: it is formatted in
 * UTC so a user west of UTC does not see the day before. That also keeps the
 * server and browser renders identical during hydration.
 *
 * @example
 * formatDate('2025-01-15') // -> "January 15, 2025"
 */
export function formatDate(
  input: string | Date,
  options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }
): string {
  const dateOnly = typeof input === 'string' && DATE_ONLY.test(input.trim());
  const date = typeof input === 'string' ? new Date(input) : input;
  const formatOptions = dateOnly ? { ...options, timeZone: options.timeZone ?? 'UTC' } : options;
  return new Intl.DateTimeFormat('en-US', formatOptions).format(date);
}

/**
 * Format a number as a currency string.
 *
 * Defaults to USD; falls back gracefully for unknown currencies.
 */
export function formatPrice(
  value: number,
  options: Intl.NumberFormatOptions & { currency?: string } = {}
): string {
  const { currency = 'USD', ...rest } = options;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
      ...rest,
    }).format(value);
  } catch {
    // A stored currency code can be malformed; keep the amount readable
    // instead of failing the whole page render.
    return `${currency} ${value.toFixed(2)}`;
  }
}

export interface DealLabelInput {
  currentPrice?: number | string | null;
  originalPrice?: number | string | null;
  /** Stored deal text. Bare amounts such as "50.00" are formatted as a discount. */
  dealInfo?: string | null;
  currency?: string;
}

const AMOUNT_ONLY = /^\s*[$€£¥]?\s*\d[\d,]*(?:\.\d+)?\s*$/;

function toAmount(value: number | string | null | undefined): number | null {
  if (value == null || value === '') return null;
  const amount = typeof value === 'number' ? value : Number(value.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

/**
 * Turn a product's prices and deal text into a readable discount label.
 *
 * Prefer the percentage derived from the prices ("19% OFF"); fall back to the
 * absolute saving ("$50 OFF") when the discount is under 5%. A non-numeric
 * deal string such as "Lightning Deal" is preserved as-is.
 */
export function formatDealLabel({
  currentPrice,
  originalPrice,
  dealInfo,
  currency = 'USD',
}: DealLabelInput): string | null {
  const rawDeal = dealInfo?.trim() || null;
  const dealAmount = rawDeal && AMOUNT_ONLY.test(rawDeal) ? toAmount(rawDeal) : null;

  // Preserve human-written deal text such as "Lightning Deal".
  if (rawDeal && dealAmount == null) return rawDeal;

  const price = toAmount(currentPrice);
  const original = toAmount(originalPrice);
  const hasDiscount = price != null && original != null && original > price;

  if (hasDiscount) {
    const percent = Math.round(((original - price) / original) * 100);
    if (percent >= 5) return `${percent}% OFF`;

    const savings = Math.round((original - price) * 100) / 100;
    try {
      return `${formatPrice(savings, {
        currency,
        minimumFractionDigits: Number.isInteger(savings) ? 0 : 2,
        maximumFractionDigits: 2,
      })} OFF`;
    } catch {
      return `$${savings.toFixed(2)} OFF`;
    }
  }

  if (dealAmount != null && dealAmount > 0) {
    try {
      return `${formatPrice(dealAmount, {
        currency,
        minimumFractionDigits: Number.isInteger(dealAmount) ? 0 : 2,
        maximumFractionDigits: 2,
      })} OFF`;
    } catch {
      return `$${dealAmount.toFixed(2)} OFF`;
    }
  }

  return null;
}

/**
 * Returns the current calendar year.
 * Centralised so tests can mock and call-sites read as intent.
 */
export function getCurrentYear(): number {
  return new Date().getFullYear();
}

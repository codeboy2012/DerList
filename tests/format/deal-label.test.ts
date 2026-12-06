import { describe, expect, it } from 'vitest';
import { formatDealLabel } from '@/lib/format';

describe('formatDealLabel', () => {
  it('uses the percentage when the prices show a meaningful discount', () => {
    expect(
      formatDealLabel({
        currentPrice: '209.99',
        originalPrice: '259.99',
        dealInfo: '50.00',
      })
    ).toBe('19% OFF');
  });

  it('formats a bare deal amount as a dollar saving when there is no comparison price', () => {
    expect(formatDealLabel({ dealInfo: '50.00' })).toBe('$50 OFF');
  });

  it('shows the absolute saving for a discount under five percent', () => {
    expect(formatDealLabel({ currentPrice: 256.99, originalPrice: 259.99 })).toBe('$3 OFF');
  });

  it('keeps human-written deal text unchanged', () => {
    expect(
      formatDealLabel({
        currentPrice: 209.99,
        originalPrice: 259.99,
        dealInfo: 'Lightning Deal',
      })
    ).toBe('Lightning Deal');
  });

  it('derives a label from the prices alone', () => {
    expect(formatDealLabel({ currentPrice: 209.99, originalPrice: 259.99 })).toBe('19% OFF');
  });

  it('returns null when there is no usable deal information', () => {
    expect(formatDealLabel({})).toBeNull();
    expect(formatDealLabel({ dealInfo: '   ' })).toBeNull();
  });
});

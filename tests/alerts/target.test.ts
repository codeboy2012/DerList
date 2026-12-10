import { describe, expect, it } from 'vitest';
import { selectAlertTargetPrice } from '@/lib/alerts';

describe('selectAlertTargetPrice', () => {
  it('uses an explicit alert target first', () => {
    expect(selectAlertTargetPrice(120, [90, 80])).toBe(120);
  });

  it('falls back to the lowest target on the user items', () => {
    expect(selectAlertTargetPrice(null, [150, 99.5, 120])).toBe(99.5);
  });

  it('ignores missing and invalid item targets', () => {
    expect(selectAlertTargetPrice(undefined, [null, Number.NaN, -5, 75.999])).toBe(76);
  });

  it('returns null when there is nothing to compare against', () => {
    expect(selectAlertTargetPrice(null, [null, undefined])).toBeNull();
  });

  it('rejects a negative explicit target and uses the item fallback', () => {
    expect(selectAlertTargetPrice(-1, [42])).toBe(42);
  });
});

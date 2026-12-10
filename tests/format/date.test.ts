import { describe, expect, it } from 'vitest';
import { formatDate } from '@/lib/format';

describe('formatDate', () => {
  it('keeps a date-only value on the same calendar day', () => {
    expect(formatDate('2026-12-20')).toBe('December 20, 2026');
    expect(formatDate('2026-12-20', { year: 'numeric', month: 'short', day: 'numeric' })).toBe(
      'Dec 20, 2026'
    );
  });

  it('still formats a full timestamp in the caller timezone', () => {
    expect(
      formatDate('2026-12-20T02:00:00Z', {
        month: 'short',
        day: 'numeric',
        timeZone: 'America/Los_Angeles',
      })
    ).toBe('Dec 19');
  });
});

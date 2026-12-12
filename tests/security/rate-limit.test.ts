import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkRateLimit,
  clearRateLimits,
  peekRateLimit,
  recordRateLimit,
  resetRateLimit,
} from '@/lib/security/rate-limit';

describe('checkRateLimit', () => {
  beforeEach(() => clearRateLimits());

  it('allows requests up to the limit and blocks the next one', () => {
    const now = 1_000_000;

    expect(checkRateLimit('login:1', 3, 60_000, now).allowed).toBe(true);
    expect(checkRateLimit('login:1', 3, 60_000, now).allowed).toBe(true);
    expect(checkRateLimit('login:1', 3, 60_000, now).allowed).toBe(true);

    const blocked = checkRateLimit('login:1', 3, 60_000, now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(60);
  });

  it('resets after the window elapses', () => {
    const start = 1_000_000;
    checkRateLimit('lookup:user', 1, 60_000, start);
    expect(checkRateLimit('lookup:user', 1, 60_000, start + 30_000).allowed).toBe(false);
    expect(checkRateLimit('lookup:user', 1, 60_000, start + 60_001).allowed).toBe(true);
  });

  it('isolates keys from each other', () => {
    checkRateLimit('a', 1, 60_000, 1_000_000);
    expect(checkRateLimit('b', 1, 60_000, 1_000_000).allowed).toBe(true);
  });

  it('peeks without consuming and records explicitly', () => {
    const now = 1_000_000;

    expect(peekRateLimit('signup:domain', 1, 60_000, now)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(peekRateLimit('signup:domain', 1, 60_000, now).allowed).toBe(true);

    recordRateLimit('signup:domain', 60_000, now);
    expect(peekRateLimit('signup:domain', 1, 60_000, now).allowed).toBe(false);
    expect(peekRateLimit('signup:domain', 1, 60_000, now + 60_001).allowed).toBe(true);
  });

  it('can be reset explicitly after a successful login', () => {
    const now = 1_000_000;
    checkRateLimit('login:email', 1, 60_000, now);
    resetRateLimit('login:email');
    expect(checkRateLimit('login:email', 1, 60_000, now).allowed).toBe(true);
  });
});

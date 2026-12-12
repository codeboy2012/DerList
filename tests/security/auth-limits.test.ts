import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkAccountCreationLimits,
  checkEmailSendLimit,
  checkPasswordResetLimits,
  EMAIL_SEND_LIMIT,
  INVITE_IP_LIMIT,
  isPublicEmailDomain,
  normalizedEmailDomain,
  PASSWORD_RESET_ACCOUNT_LIMIT,
  PASSWORD_RESET_IP_LIMIT,
  PUBLIC_DOMAIN_UNKNOWN_IP_LIMIT,
  recordAccountCreation,
  SIGNUP_DOMAIN_LIMIT,
  SIGNUP_IP_LIMIT,
  SIGNUP_IP_WINDOW_MS,
} from '@/lib/security/auth-limits';
import { clearRateLimits } from '@/lib/security/rate-limit';

describe('account creation limits', () => {
  const now = 1_000_000;
  const ip = '203.0.113.5';

  beforeEach(() => clearRateLimits());

  it('allows normal sign-ups from different addresses', () => {
    expect(checkAccountCreationLimits(ip, 'alice@example.test', { now }).allowed).toBe(true);
    recordAccountCreation('alice@example.test', ip, now);

    expect(checkAccountCreationLimits('203.0.113.6', 'bob@example.test', { now }).allowed).toBe(
      true
    );
    recordAccountCreation('bob@example.test', '203.0.113.6', now);

    expect(checkAccountCreationLimits('203.0.113.7', 'carol@another.test', { now }).allowed).toBe(
      true
    );
  });

  it('limits one IP per day across different email domains', () => {
    for (let attempt = 0; attempt < SIGNUP_IP_LIMIT; attempt += 1) {
      expect(
        checkAccountCreationLimits(ip, `user${attempt}@domain${attempt}.test`, { now }).allowed
      ).toBe(true);
    }

    const blocked = checkAccountCreationLimits(ip, 'next@another.test', { now });
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(SIGNUP_IP_WINDOW_MS / 1000);
  });

  it('does not let blocked attempts charge a custom domain', () => {
    for (let attempt = 0; attempt < SIGNUP_IP_LIMIT; attempt += 1) {
      expect(checkAccountCreationLimits(ip, `burn${attempt}@burn.test`, { now }).allowed).toBe(
        true
      );
    }

    for (let attempt = SIGNUP_IP_LIMIT; attempt < 10; attempt += 1) {
      expect(checkAccountCreationLimits(ip, `burn${attempt}@burn.test`, { now }).allowed).toBe(
        false
      );
    }

    // No completed account charged the domain, so a fresh caller can use it.
    expect(checkAccountCreationLimits('198.51.100.9', 'fresh@burn.test', { now }).allowed).toBe(
      true
    );
  });

  it('counts only completed accounts toward the domain limit', () => {
    for (let attempt = 0; attempt < SIGNUP_DOMAIN_LIMIT; attempt += 1) {
      const email = `Person${attempt}@Example.TEST`;
      expect(checkAccountCreationLimits(`198.51.100.${attempt}`, email, { now }).allowed).toBe(
        true
      );
      recordAccountCreation(email, `198.51.100.${attempt}`, now);
    }

    expect(checkAccountCreationLimits('198.51.100.200', 'next@example.test', { now }).allowed).toBe(
      false
    );
    expect(
      checkAccountCreationLimits('198.51.100.201', 'fresh@unrelated.test', { now }).allowed
    ).toBe(true);
  });

  it('groups subdomains under one registrable domain', () => {
    for (let attempt = 0; attempt < SIGNUP_DOMAIN_LIMIT; attempt += 1) {
      const email = `user${attempt}@sub${attempt}.attacker.test`;
      expect(checkAccountCreationLimits(`198.51.100.${attempt}`, email, { now }).allowed).toBe(
        true
      );
      recordAccountCreation(email, `198.51.100.${attempt}`, now);
    }

    expect(
      checkAccountCreationLimits('198.51.100.210', 'fresh@another.attacker.test', { now }).allowed
    ).toBe(false);
  });

  it('does not cap a public provider globally', () => {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const email = `gmail${attempt}@gmail.com`;
      const gmailIp = `198.51.100.${attempt}`;
      expect(checkAccountCreationLimits(gmailIp, email, { now }).allowed).toBe(true);
      recordAccountCreation(email, gmailIp, now);
    }

    expect(checkAccountCreationLimits('203.0.113.250', 'fresh@gmail.com', { now }).allowed).toBe(
      true
    );
  });

  it('recognises public email providers', () => {
    const publicDomains = [
      'gmail.com',
      'googlemail.com',
      'outlook.com',
      'outlook.fr',
      'hotmail.it',
      'yahoo.co.uk',
      'yahoo.co.nz',
      'yahoo.com.sg',
      'live.nl',
      'gmx.co.uk',
      'gmx.us',
      'tuta.com',
      'sina.com.cn',
      'fastmail.net',
      'optonline.net',
    ];

    expect(publicDomains.filter((domain) => !isPublicEmailDomain(domain))).toEqual([]);
    expect(normalizedEmailDomain('user@mail.sina.com.cn')).toBe('sina.com.cn');
    expect(isPublicEmailDomain(normalizedEmailDomain('user@mail.sina.com.cn'))).toBe(true);
    expect(isPublicEmailDomain('company.test')).toBe(false);
    expect(isPublicEmailDomain(null)).toBe(false);
  });

  it('limits public providers per IP', () => {
    for (let attempt = 0; attempt < SIGNUP_IP_LIMIT; attempt += 1) {
      expect(checkAccountCreationLimits(ip, `gmail${attempt}@gmail.com`, { now }).allowed).toBe(
        true
      );
    }

    expect(checkAccountCreationLimits(ip, 'blocked@gmail.com', { now }).allowed).toBe(false);
  });

  it('keeps a high fallback for public providers without a client IP', () => {
    expect(PUBLIC_DOMAIN_UNKNOWN_IP_LIMIT).toBeGreaterThanOrEqual(100);
    expect(PUBLIC_DOMAIN_UNKNOWN_IP_LIMIT).toBeGreaterThan(SIGNUP_DOMAIN_LIMIT);

    for (let attempt = 0; attempt < PUBLIC_DOMAIN_UNKNOWN_IP_LIMIT; attempt += 1) {
      const email = `fallback${attempt}@gmail.com`;
      expect(checkAccountCreationLimits(null, email, { now }).allowed).toBe(true);
      recordAccountCreation(email, null, now);
    }

    expect(checkAccountCreationLimits(null, 'blocked@gmail.com', { now }).allowed).toBe(false);
    expect(checkAccountCreationLimits(null, 'fresh@outlook.com', { now }).allowed).toBe(true);
    expect(checkAccountCreationLimits('203.0.113.77', 'known@gmail.com', { now }).allowed).toBe(
      true
    );
  });

  it('treats the production unknown IP sentinel as no client IP', () => {
    for (let attempt = 0; attempt < SIGNUP_IP_LIMIT + 1; attempt += 1) {
      const email = `unknown${attempt}@gmail.com`;
      expect(checkAccountCreationLimits('unknown', email, { now }).allowed).toBe(true);
      recordAccountCreation(email, 'unknown', now);
    }
  });

  it('gives invite acceptance its own IP allowance', () => {
    for (let attempt = 0; attempt < INVITE_IP_LIMIT; attempt += 1) {
      expect(
        checkAccountCreationLimits(ip, `invitee${attempt}@invited${attempt}.test`, {
          flow: 'invite',
          now,
        }).allowed
      ).toBe(true);
    }

    expect(
      checkAccountCreationLimits(ip, 'extra@invited.test', { flow: 'invite', now }).allowed
    ).toBe(false);

    // The public registration allowance is separate and still unused.
    expect(checkAccountCreationLimits(ip, 'register@example.test', { now }).allowed).toBe(true);
  });

  it('shares the domain allowance between registration and invite acceptance', () => {
    for (let attempt = 0; attempt < SIGNUP_DOMAIN_LIMIT - 1; attempt += 1) {
      const email = `member${attempt}@company.test`;
      expect(checkAccountCreationLimits(`198.51.100.${attempt}`, email, { now }).allowed).toBe(
        true
      );
      recordAccountCreation(email, `198.51.100.${attempt}`, now);
    }

    expect(
      checkAccountCreationLimits(ip, 'last@company.test', { flow: 'invite', now }).allowed
    ).toBe(true);
    recordAccountCreation('last@company.test', ip, now);

    expect(checkAccountCreationLimits('198.51.100.220', 'next@company.test', { now }).allowed).toBe(
      false
    );
  });

  it('allows new accounts after the window', () => {
    for (let attempt = 0; attempt < SIGNUP_IP_LIMIT; attempt += 1) {
      checkAccountCreationLimits(ip, `window${attempt}@domain${attempt}.test`, { now });
    }

    expect(
      checkAccountCreationLimits(ip, 'later@example.test', {
        now: now + SIGNUP_IP_WINDOW_MS + 1,
      }).allowed
    ).toBe(true);
  });

  it('normalises the email domain for the counter key', () => {
    expect(normalizedEmailDomain('  Alice@Example.TEST.  ')).toBe('example.test');
    expect(normalizedEmailDomain('user@a1.attacker.test')).toBe('attacker.test');
    expect(normalizedEmailDomain('user@mail.example.co.uk')).toBe('example.co.uk');
    expect(normalizedEmailDomain('user@gmail.com')).toBe('gmail.com');
    expect(normalizedEmailDomain('user@')).toBeNull();
    expect(normalizedEmailDomain('no-domain')).toBeNull();
  });
});

describe('password recovery and email limits', () => {
  const now = 1_000_000;

  beforeEach(() => clearRateLimits());

  it('limits password recovery by IP and account', () => {
    for (let attempt = 0; attempt < PASSWORD_RESET_IP_LIMIT; attempt += 1) {
      expect(
        checkPasswordResetLimits('203.0.113.9', `acct${attempt}@example.test`, now).allowed
      ).toBe(true);
    }
    expect(checkPasswordResetLimits('203.0.113.9', 'fresh@example.test', now).allowed).toBe(false);

    clearRateLimits();

    for (let attempt = 0; attempt < PASSWORD_RESET_ACCOUNT_LIMIT; attempt += 1) {
      expect(
        checkPasswordResetLimits(`203.0.113.${attempt + 20}`, 'same@example.test', now).allowed
      ).toBe(true);
    }
    expect(checkPasswordResetLimits('203.0.113.99', 'same@example.test', now).allowed).toBe(false);
  });

  it('limits how often one account can trigger email', () => {
    for (let attempt = 0; attempt < EMAIL_SEND_LIMIT; attempt += 1) {
      expect(checkEmailSendLimit('user-1', now).allowed).toBe(true);
    }
    expect(checkEmailSendLimit('user-1', now).allowed).toBe(false);
    expect(checkEmailSendLimit('user-2', now).allowed).toBe(true);
  });
});

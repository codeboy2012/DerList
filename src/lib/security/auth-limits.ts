import {
  checkRateLimit,
  peekRateLimit,
  recordRateLimit,
  type RateLimitResult,
} from '@/lib/security/rate-limit';

/**
 * Abuse limits for the public authentication surface.
 *
 * These are per-process like the rest of the rate limiter; a multi-replica
 * deployment needs a shared store, which is documented in the README.
 */

/**
 * A successful account can spend 5,000 Crawl4AI requests a day, so five new
 * accounts from one IP would already take half of the shared 50,000-request
 * cap. Five per day is far above what a person or a household needs.
 *
 * Invite acceptance has its own, larger IP allowance because an administrator
 * approved each invite. Both flows share the custom-domain counter, so switching
 * between them cannot multiply the allowance.
 *
 * Public email providers (Gmail, Outlook, Yahoo and similar) are shared by
 * unrelated people. A global cap on one of them lets a single attacker block
 * every sign-up from that provider, so these domains use the per-IP counter
 * instead. A high fallback cap applies only when the proxy did not provide an IP.
 *
 * Only a completed account charges a domain counter. An unauthenticated
 * caller therefore cannot use failed requests to block sign-ups for a whole
 * email domain.
 */
function envLimit(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// The browser suite creates many accounts from one test runner. These
// overrides keep the production defaults covered by the unit tests while
// stopping the E2E suite from spending its daily signup allowance.
export const SIGNUP_IP_LIMIT = envLimit('SIGNUP_IP_LIMIT', 5);
export const SIGNUP_IP_WINDOW_MS = 24 * 60 * 60 * 1000;
export const INVITE_IP_LIMIT = envLimit('INVITE_IP_LIMIT', 20);
/** Strict daily cap for a custom domain shared by an organization. */
export const SIGNUP_DOMAIN_LIMIT = envLimit('SIGNUP_DOMAIN_LIMIT', 20);
/** Safety cap for public providers only when the client IP is unknown. */
export const PUBLIC_DOMAIN_UNKNOWN_IP_LIMIT = 500;
export const SIGNUP_DOMAIN_WINDOW_MS = 24 * 60 * 60 * 1000;

export const PASSWORD_RESET_IP_LIMIT = 5;
export const PASSWORD_RESET_IP_WINDOW_MS = 15 * 60 * 1000;
export const PASSWORD_RESET_ACCOUNT_LIMIT = 3;
export const PASSWORD_RESET_ACCOUNT_WINDOW_MS = 15 * 60 * 1000;

export const EMAIL_SEND_LIMIT = 3;
export const EMAIL_SEND_WINDOW_MS = 60 * 60 * 1000;

export interface LimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export type AccountCreationFlow = 'registration' | 'invite';

export interface AccountCreationOptions {
  flow?: AccountCreationFlow;
  now?: number;
}

function decide(...results: RateLimitResult[]): LimitDecision {
  const blocked = results.find((result) => !result.allowed);
  return blocked
    ? { allowed: false, retryAfterSeconds: blocked.retryAfterSeconds }
    : { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Common two-label public suffixes. These are enough to group subdomains
 * under one registrable domain without adding a public-suffix dependency.
 */
const MULTI_LABEL_SUFFIXES = new Set([
  'ac.jp',
  'ac.nz',
  'ac.uk',
  'co.id',
  'co.il',
  'co.in',
  'co.jp',
  'co.ke',
  'co.kr',
  'co.nz',
  'co.th',
  'co.uk',
  'co.za',
  'com.ar',
  'com.au',
  'com.br',
  'com.cn',
  'com.hk',
  'com.mx',
  'com.my',
  'com.ng',
  'com.ph',
  'com.sa',
  'com.sg',
  'com.tr',
  'com.tw',
  'com.ua',
  'com.vn',
  'edu.au',
  'edu.br',
  'edu.cn',
  'firm.in',
  'gen.in',
  'go.jp',
  'go.kr',
  'gov.au',
  'gov.br',
  'gov.cn',
  'gov.uk',
  'govt.nz',
  'id.au',
  'ind.in',
  'ltd.uk',
  'me.uk',
  'ne.jp',
  'ne.kr',
  'net.au',
  'net.br',
  'net.cn',
  'net.in',
  'net.nz',
  'net.uk',
  'nhs.uk',
  'or.jp',
  'or.kr',
  'org.au',
  'org.br',
  'org.cn',
  'org.il',
  'org.in',
  'org.nz',
  'org.uk',
  'plc.uk',
  'sch.uk',
  'school.nz',
]);

function registrableDomain(host: string): string {
  const labels = host.split('.').filter(Boolean);
  if (labels.length <= 2) return labels.join('.');

  const suffix = labels.slice(-2).join('.');
  return labels.slice(MULTI_LABEL_SUFFIXES.has(suffix) ? -3 : -2).join('.');
}

/**
 * Registrable domain of an email address, lowercased and with trailing dots
 * removed. Returns null when the address has no domain, so the counter is
 * skipped.
 */
export function normalizedEmailDomain(email: string): string | null {
  const at = email.lastIndexOf('@');
  if (at === -1) return null;

  const host = email
    .slice(at + 1)
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '');
  return host ? registrableDomain(host) : null;
}

/**
 * Consumer email domains. These are shared by unrelated people, so a global
 * sign-up cap would let one attacker block every user of the provider. The
 * entries are registrable domains, matching {@link normalizedEmailDomain}.
 */
const PUBLIC_EMAIL_DOMAINS = new Set([
  // Google
  'gmail.com',
  'googlemail.com',
  // Microsoft
  'hotmail.be',
  'hotmail.ca',
  'hotmail.co.nz',
  'hotmail.co.uk',
  'hotmail.com',
  'hotmail.com.au',
  'hotmail.com.br',
  'hotmail.com.hk',
  'hotmail.com.mx',
  'hotmail.com.sg',
  'hotmail.com.tr',
  'hotmail.de',
  'hotmail.dk',
  'hotmail.es',
  'hotmail.fi',
  'hotmail.fr',
  'hotmail.it',
  'hotmail.nl',
  'hotmail.no',
  'hotmail.pl',
  'hotmail.pt',
  'hotmail.se',
  'live.be',
  'live.ca',
  'live.co.nz',
  'live.co.uk',
  'live.com',
  'live.com.au',
  'live.com.br',
  'live.com.hk',
  'live.com.sg',
  'live.de',
  'live.dk',
  'live.es',
  'live.fi',
  'live.fr',
  'live.it',
  'live.nl',
  'live.no',
  'live.pl',
  'live.pt',
  'live.se',
  'msn.com',
  'outlook.be',
  'outlook.ca',
  'outlook.co.nz',
  'outlook.co.uk',
  'outlook.com',
  'outlook.com.au',
  'outlook.com.br',
  'outlook.com.hk',
  'outlook.com.sg',
  'outlook.com.tr',
  'outlook.de',
  'outlook.dk',
  'outlook.es',
  'outlook.fi',
  'outlook.fr',
  'outlook.it',
  'outlook.jp',
  'outlook.nl',
  'outlook.no',
  'outlook.pl',
  'outlook.pt',
  'outlook.se',
  // Yahoo
  'rocketmail.com',
  'yahoo.be',
  'yahoo.ca',
  'yahoo.co.id',
  'yahoo.co.in',
  'yahoo.co.jp',
  'yahoo.co.nz',
  'yahoo.co.th',
  'yahoo.co.uk',
  'yahoo.com',
  'yahoo.com.ar',
  'yahoo.com.au',
  'yahoo.com.br',
  'yahoo.com.hk',
  'yahoo.com.mx',
  'yahoo.com.my',
  'yahoo.com.ph',
  'yahoo.com.sa',
  'yahoo.com.sg',
  'yahoo.com.tr',
  'yahoo.com.tw',
  'yahoo.com.vn',
  'yahoo.de',
  'yahoo.dk',
  'yahoo.es',
  'yahoo.fi',
  'yahoo.fr',
  'yahoo.gr',
  'yahoo.ie',
  'yahoo.it',
  'yahoo.nl',
  'yahoo.no',
  'yahoo.pl',
  'yahoo.pt',
  'yahoo.ro',
  'yahoo.se',
  'ymail.com',
  // Apple
  'icloud.com',
  'mac.com',
  'me.com',
  // Proton
  'pm.me',
  'proton.me',
  'protonmail.ch',
  'protonmail.com',
  // AOL / legacy
  'aim.com',
  'aol.com',
  'juno.com',
  'lycos.com',
  // GMX / Mail.com
  'email.com',
  'gmx.at',
  'gmx.ch',
  'gmx.co.uk',
  'gmx.com',
  'gmx.de',
  'gmx.es',
  'gmx.fr',
  'gmx.it',
  'gmx.net',
  'gmx.us',
  'mail.com',
  // Zoho
  'zoho.com',
  'zoho.com.au',
  'zoho.eu',
  'zoho.in',
  'zoho.jp',
  'zohomail.com',
  // Fastmail / privacy
  'fastmail.com',
  'fastmail.fm',
  'fastmail.net',
  'hey.com',
  'hushmail.com',
  'keemail.me',
  'mailbox.org',
  'posteo.de',
  'runbox.com',
  'startmail.com',
  'tuta.com',
  'tuta.io',
  'tutanota.com',
  'tutanota.de',
  // Yandex / Mail.ru
  'bk.ru',
  'inbox.ru',
  'internet.ru',
  'list.ru',
  'mail.ru',
  'rambler.ru',
  'ya.ru',
  'yandex.by',
  'yandex.com',
  'yandex.com.tr',
  'yandex.kz',
  'yandex.ru',
  'yandex.ua',
  // Chinese and Korean providers
  '126.com',
  '139.com',
  '163.com',
  '188.com',
  '189.cn',
  '21cn.com',
  'daum.net',
  'foxmail.com',
  'hanmail.net',
  'nate.com',
  'naver.com',
  'qq.com',
  'sina.cn',
  'sina.com',
  'sina.com.cn',
  'sohu.com',
  'yeah.net',
  // European and Brazilian providers
  'abv.bg',
  'alice.it',
  'bluewin.ch',
  'bol.com.br',
  'bredband.net',
  'broadpark.no',
  'centrum.cz',
  'chello.nl',
  'clix.pt',
  'comhem.se',
  'elisanet.fi',
  'email.cz',
  'free.fr',
  'freenet.de',
  'gazeta.pl',
  'hetnet.nl',
  'hispeed.ch',
  'home.nl',
  'i.ua',
  'interia.pl',
  'kpnmail.nl',
  'laposte.net',
  'libero.it',
  'luukku.com',
  'mail.bg',
  'mail.dk',
  'mail.pt',
  'meta.ua',
  'netcabo.pt',
  'o2.pl',
  'onet.pl',
  'online.no',
  'op.pl',
  'orange.fr',
  'orange.pl',
  'planet.nl',
  'post.dk',
  'proximus.be',
  'sapo.pt',
  'seznam.cz',
  'sfr.fr',
  'skynet.be',
  'suomi24.fi',
  'sunrise.ch',
  't-online.de',
  'tele2.se',
  'telefonica.net',
  'telenet.be',
  'telia.com',
  'telenor.se',
  'terra.com.br',
  'tin.it',
  'tiscali.it',
  'uol.com.br',
  'virgilio.it',
  'wanadoo.fr',
  'web.de',
  'wp.pl',
  'xs4all.nl',
  'ziggo.nl',
  // Japanese carriers and portals
  'biglobe.ne.jp',
  'docomo.ne.jp',
  'excite.co.jp',
  'ezweb.ne.jp',
  'goo.ne.jp',
  'hotmail.co.jp',
  'live.jp',
  'livedoor.com',
  'nifty.com',
  'ocn.ne.jp',
  'plala.or.jp',
  'so-net.ne.jp',
  'softbank.jp',
  'softbank.ne.jp',
  'ybb.ne.jp',
  // US and Canadian ISPs
  'att.net',
  'bellsouth.net',
  'charter.net',
  'comcast.net',
  'cox.net',
  'earthlink.net',
  'optonline.net',
  'roadrunner.com',
  'rogers.com',
  'sbcglobal.net',
  'shaw.ca',
  'telus.net',
  'verizon.net',
  // Other
  'bigpond.com',
  'optusnet.com.au',
  'rediffmail.com',
  'sify.com',
  'xtra.co.nz',
]);

/**
 * True when a normalized domain belongs to a consumer email provider.
 *
 * A missing provider keeps the strict custom-domain cap; add new consumer
 * domains here so their users are not blocked by a shared global counter.
 */
export function isPublicEmailDomain(domain: string | null): boolean {
  return domain != null && PUBLIC_EMAIL_DOMAINS.has(domain);
}

/** Treat a missing proxy header as no IP, not as one shared client. */
function usableIpAddress(ipAddress: string | null): string | null {
  return ipAddress && ipAddress !== 'unknown' ? ipAddress : null;
}

/**
 * Check account creation and invite acceptance by client IP and email domain.
 *
 * The IP counter moves on every valid attempt, so a caller can only use up
 * their own allowance. Custom domains use a strict global counter; public
 * providers use the IP counter so one attacker cannot block the provider.
 * The domain counters are only read here; the IP counter moves on every valid
 * attempt. Call {@link recordAccountCreation} after the account exists.
 */
export function checkAccountCreationLimits(
  ipAddress: string | null,
  email: string,
  options: AccountCreationOptions = {}
): LimitDecision {
  const flow = options.flow ?? 'registration';
  const now = options.now ?? Date.now();
  const ip = usableIpAddress(ipAddress);
  const domain = normalizedEmailDomain(email);

  if (domain) {
    if (isPublicEmailDomain(domain)) {
      // Public providers are shared by unrelated people. A global cap would
      // let one attacker block every Gmail sign-up. The per-IP counter below
      // is the normal control; keep a high fallback when the proxy did not
      // provide an IP.
      if (!ip) {
        const fallback = peekRateLimit(
          `signup:public-domain:${domain}`,
          PUBLIC_DOMAIN_UNKNOWN_IP_LIMIT,
          SIGNUP_DOMAIN_WINDOW_MS,
          now
        );
        if (!fallback.allowed) return decide(fallback);
      }
    } else {
      const domainResult = peekRateLimit(
        `signup:domain:${domain}`,
        SIGNUP_DOMAIN_LIMIT,
        SIGNUP_DOMAIN_WINDOW_MS,
        now
      );
      if (!domainResult.allowed) return decide(domainResult);
    }
  }

  // A missing proxy header gives every caller the same "unknown" IP. Skipping
  // the IP key there is safer than blocking every sign-up on the instance.
  if (ip) {
    const isInvite = flow === 'invite';
    const ipResult = checkRateLimit(
      isInvite ? `signup:invite:ip:${ip}` : `signup:ip:${ip}`,
      isInvite ? INVITE_IP_LIMIT : SIGNUP_IP_LIMIT,
      SIGNUP_IP_WINDOW_MS,
      now
    );
    if (!ipResult.allowed) return decide(ipResult);
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Charge a domain counter after an account was created.
 *
 * Custom domains use the strict global counter. Public providers are limited
 * per IP, so they are charged to the high fallback only when the proxy did
 * not provide an IP.
 */
export function recordAccountCreation(
  email: string,
  ipAddress: string | null,
  now: number = Date.now()
): void {
  const domain = normalizedEmailDomain(email);
  if (!domain) return;

  if (isPublicEmailDomain(domain)) {
    if (!usableIpAddress(ipAddress)) {
      recordRateLimit(`signup:public-domain:${domain}`, SIGNUP_DOMAIN_WINDOW_MS, now);
    }
    return;
  }

  recordRateLimit(`signup:domain:${domain}`, SIGNUP_DOMAIN_WINDOW_MS, now);
}

/** Limit password-recovery requests by client IP and by identifier. */
export function checkPasswordResetLimits(
  ipAddress: string,
  identifier: string,
  now: number = Date.now()
): LimitDecision {
  return decide(
    checkRateLimit(
      `reset:ip:${ipAddress}`,
      PASSWORD_RESET_IP_LIMIT,
      PASSWORD_RESET_IP_WINDOW_MS,
      now
    ),
    checkRateLimit(
      `reset:account:${identifier.trim().toLowerCase()}`,
      PASSWORD_RESET_ACCOUNT_LIMIT,
      PASSWORD_RESET_ACCOUNT_WINDOW_MS,
      now
    )
  );
}

/** Limit how often one account can trigger an outgoing email. */
export function checkEmailSendLimit(userId: string, now: number = Date.now()): LimitDecision {
  return decide(
    checkRateLimit(`email:user:${userId}`, EMAIL_SEND_LIMIT, EMAIL_SEND_WINDOW_MS, now)
  );
}

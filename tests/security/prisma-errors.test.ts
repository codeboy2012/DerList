/**
 * Unique-violation discrimination.
 *
 * A P2002 must only be treated as the recoverable product-URL race when the
 * violated constraint is actually the canonical URL. Every other unique
 * violation has to stay unrecognised so callers rethrow it.
 */
import { describe, expect, it } from 'vitest';
import { isUniqueViolationOn } from '@/lib/prisma-errors';

const hasDatabase = Boolean(process.env.DATABASE_URL);

/** Shape produced by Prisma 7 with the pg driver adapter. */
function adapterError(constraint: string) {
  return {
    code: 'P2002',
    meta: {
      modelName: 'Product',
      driverAdapterError: {
        name: 'DriverAdapterError',
        cause: {
          originalCode: '23505',
          kind: 'UniqueConstraintViolation',
          constraint: { index: constraint },
          table: 'products',
        },
      },
    },
    message: `Unique constraint failed on the constraint: \`${constraint}\``,
  };
}

describe('isUniqueViolationOn', () => {
  it('matches the generated PostgreSQL constraint for the named column', () => {
    expect(
      isUniqueViolationOn(adapterError('products_canonicalUrl_key'), 'canonicalUrl', 'products')
    ).toBe(true);
  });

  it('matches field names reported by Prisma engines', () => {
    expect(
      isUniqueViolationOn(
        { code: 'P2002', meta: { target: ['canonicalUrl'] } },
        'canonicalUrl',
        'products'
      )
    ).toBe(true);
    expect(
      isUniqueViolationOn(
        { code: 'P2002', meta: { target: 'products.canonicalUrl' } },
        'canonicalUrl',
        'products'
      )
    ).toBe(true);
  });

  it('does not match a unique violation on another column of the same table', () => {
    expect(isUniqueViolationOn(adapterError('products_sku_key'), 'canonicalUrl', 'products')).toBe(
      false
    );
    expect(
      isUniqueViolationOn({ code: 'P2002', meta: { target: ['sku'] } }, 'canonicalUrl', 'products')
    ).toBe(false);
  });

  it('does not match another table or an unknown constraint', () => {
    expect(isUniqueViolationOn(adapterError('users_email_key'), 'canonicalUrl', 'products')).toBe(
      false
    );
    expect(isUniqueViolationOn(adapterError('tmp_probe_sku_key'), 'canonicalUrl', 'products')).toBe(
      false
    );
  });

  it('does not match when the constraint is missing from the error', () => {
    expect(isUniqueViolationOn({ code: 'P2002' }, 'canonicalUrl', 'products')).toBe(false);
    expect(
      isUniqueViolationOn(
        { code: 'P2002', meta: { modelName: 'Product' } },
        'canonicalUrl',
        'products'
      )
    ).toBe(false);
  });

  it('ignores non-unique-violation errors', () => {
    expect(isUniqueViolationOn({ code: 'P2025' }, 'canonicalUrl', 'products')).toBe(false);
    expect(
      isUniqueViolationOn(new Error('Unique constraint failed'), 'canonicalUrl', 'products')
    ).toBe(false);
    expect(isUniqueViolationOn(null, 'canonicalUrl', 'products')).toBe(false);
  });
});

describe.skipIf(!hasDatabase)('isUniqueViolationOn with real Prisma errors', () => {
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  it('recognises a real canonical-URL collision and rejects a real email collision', async () => {
    const { prisma } = await import('@/lib/prisma');

    try {
      const url = `https://unique-probe.test/${suffix}`;
      await prisma.product.create({ data: { title: 'Unique probe', canonicalUrl: url } });

      const urlError = await prisma.product
        .create({ data: { title: 'Unique probe duplicate', canonicalUrl: url } })
        .then(
          () => null,
          (error: unknown) => error
        );
      expect(isUniqueViolationOn(urlError, 'canonicalUrl', 'products')).toBe(true);
      expect(isUniqueViolationOn(urlError, 'sku', 'products')).toBe(false);

      const email = `unique-probe-${suffix}@example.test`;
      await prisma.user.create({
        data: {
          email,
          username: `unique-probe-${suffix}`,
          displayName: 'Unique Probe',
          passwordHash: 'not-a-real-hash',
        },
      });

      const emailError = await prisma.user
        .create({
          data: {
            email,
            username: `unique-probe-2-${suffix}`,
            displayName: 'Unique Probe 2',
            passwordHash: 'not-a-real-hash',
          },
        })
        .then(
          () => null,
          (error: unknown) => error
        );
      expect(isUniqueViolationOn(emailError, 'email', 'users')).toBe(true);
      // The exact regression: an unrelated P2002 must not look like the URL race.
      expect(isUniqueViolationOn(emailError, 'canonicalUrl', 'products')).toBe(false);
    } finally {
      await prisma.user.deleteMany({ where: { email: { contains: suffix } } });
      await prisma.product.deleteMany({ where: { canonicalUrl: { contains: suffix } } });
      await prisma.$disconnect();
    }
  });
});

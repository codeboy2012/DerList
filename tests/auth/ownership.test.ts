import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { count, findUnique, update, logAudit } = vi.hoisted(() => ({
  count: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: { user: { count, findUnique, update } },
}));

vi.mock('@/lib/audit', () => ({
  AuditAction: { USER_OWNERSHIP_TRANSFERRED: 'user.ownership_transferred' },
  logAudit,
}));

const { claimConfiguredOwnership, configuredOwnerEmail, isOwnerVacant } =
  await import('@/lib/auth/ownership');

const previousOwnerEmail = process.env.INSTANCE_OWNER_EMAIL;

describe('configured instance owner', () => {
  beforeEach(() => {
    count.mockReset();
    findUnique.mockReset();
    update.mockReset();
    logAudit.mockReset();
    update.mockResolvedValue({});
    logAudit.mockResolvedValue(undefined);
  });

  afterEach(() => {
    if (previousOwnerEmail === undefined) {
      delete process.env.INSTANCE_OWNER_EMAIL;
    } else {
      process.env.INSTANCE_OWNER_EMAIL = previousOwnerEmail;
    }
  });

  it('reads a normalised address from the environment', () => {
    process.env.INSTANCE_OWNER_EMAIL = '  Owner@Example.TEST  ';
    expect(configuredOwnerEmail()).toBe('owner@example.test');
    delete process.env.INSTANCE_OWNER_EMAIL;
    expect(configuredOwnerEmail()).toBeNull();
  });

  it('treats the role as vacant only when no owner exists', async () => {
    count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    await expect(isOwnerVacant()).resolves.toBe(true);
    await expect(isOwnerVacant()).resolves.toBe(false);
  });

  it('promotes the configured address while the role is vacant', async () => {
    process.env.INSTANCE_OWNER_EMAIL = 'Owner@Example.test';
    count.mockResolvedValue(0);
    findUnique.mockResolvedValue({ id: 'u1', email: 'owner@example.test' });

    await expect(claimConfiguredOwnership('u1')).resolves.toBe(true);
    expect(update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { role: 'OWNER' } });
    expect(logAudit).toHaveBeenCalledTimes(1);
  });

  it('leaves the ownership alone when an owner already exists', async () => {
    process.env.INSTANCE_OWNER_EMAIL = 'owner@example.test';
    count.mockResolvedValue(1);

    await expect(claimConfiguredOwnership('u1')).resolves.toBe(false);
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('ignores an account with a different address', async () => {
    process.env.INSTANCE_OWNER_EMAIL = 'owner@example.test';
    count.mockResolvedValue(0);
    findUnique.mockResolvedValue({ id: 'u2', email: 'someone@example.test' });

    await expect(claimConfiguredOwnership('u2')).resolves.toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it('does no database work when no address is configured', async () => {
    delete process.env.INSTANCE_OWNER_EMAIL;

    await expect(claimConfiguredOwnership('u1')).resolves.toBe(false);
    expect(count).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });
});

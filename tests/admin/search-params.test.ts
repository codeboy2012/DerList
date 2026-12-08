import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  waitlist: { findMany: vi.fn(), count: vi.fn() },
  user: { findMany: vi.fn(), count: vi.fn() },
  invitation: { findMany: vi.fn(), count: vi.fn() },
  auditLog: { findMany: vi.fn(), count: vi.fn() },
}));

vi.mock('@/lib/auth', () => ({
  requireAdmin: async () => ({ id: 'admin-1', role: 'ADMIN' }),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/site-config', () => ({
  siteConfig: { name: 'DerList', url: 'https://derlist.test' },
}));
vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ href, children }: { href?: string; children?: ReactNode }) =>
      createElement('a', { href }, children),
  };
});
vi.mock('@/app/admin/waitlist/WaitlistTable', () => ({ WaitlistTable: () => null }));
vi.mock('@/app/admin/users/UserActions', () => ({ UserActions: () => null }));
vi.mock('@/app/admin/invitations/CreateInvitationForm', () => ({
  CreateInvitationForm: () => 'create-invitation-form-marker',
}));
vi.mock('@/app/admin/invitations/InvitationActions', () => ({
  InvitationActions: () => null,
}));

const { default: AdminWaitlistPage } = await import('@/app/admin/waitlist/page');
const { default: AdminUsersPage } = await import('@/app/admin/users/page');
const { default: AdminInvitationsPage } = await import('@/app/admin/invitations/page');
const { default: AdminAuditPage } = await import('@/app/admin/audit/page');

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.waitlist.findMany.mockResolvedValue([]);
  prismaMock.waitlist.count.mockResolvedValue(0);
  prismaMock.user.findMany.mockResolvedValue([]);
  prismaMock.user.count.mockResolvedValue(0);
  prismaMock.invitation.findMany.mockResolvedValue([]);
  prismaMock.invitation.count.mockResolvedValue(0);
  prismaMock.auditLog.findMany.mockResolvedValue([]);
  prismaMock.auditLog.count.mockResolvedValue(0);
});

describe('admin page duplicate search parameters', () => {
  it('uses the first waitlist q, page, and filter values', async () => {
    await AdminWaitlistPage({
      searchParams: Promise.resolve({
        q: ['needle', 'other'],
        page: ['2', '3'],
        filter: ['approved', 'pending'],
      }),
    });

    expect(prismaMock.waitlist.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ name: { contains: 'needle', mode: 'insensitive' } }]),
          approvedAt: { not: null },
        }),
        skip: 20,
      })
    );
  });

  it('uses the first users q, page, and sort values', async () => {
    await AdminUsersPage({
      searchParams: Promise.resolve({
        q: ['alice', 'bob'],
        page: ['3', '4'],
        action: ['create', 'other'],
        sort: ['oldest', 'email'],
      }),
    });

    expect(prismaMock.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ email: { contains: 'alice', mode: 'insensitive' } }]),
        }),
        orderBy: { createdAt: 'asc' },
        skip: 40,
      })
    );
  });

  it('uses the first invitations q, page, and action values', async () => {
    const html = renderToStaticMarkup(
      await AdminInvitationsPage({
        searchParams: Promise.resolve({
          q: ['invite@example.test', 'other@example.test'],
          page: ['2', '4'],
          action: ['create', 'other'],
        }),
      })
    );

    expect(html).toContain('create-invitation-form-marker');
    expect(prismaMock.invitation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: { contains: 'invite@example.test', mode: 'insensitive' } },
        skip: 20,
      })
    );
  });

  it('uses the first audit q, page, and action values', async () => {
    await AdminAuditPage({
      searchParams: Promise.resolve({
        q: ['actor', 'other'],
        page: ['2', '5'],
        action: ['user', 'invitation'],
      }),
    });

    expect(prismaMock.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([{ actorName: { contains: 'actor', mode: 'insensitive' } }]),
          action: { startsWith: 'user' },
        }),
        skip: 30,
      })
    );
  });
});

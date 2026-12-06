import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditAction, logAudit } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth';
import { setProviderGlobalEnabled } from '@/lib/providers/global-policy';
import { setProviderGlobalEnabledAction } from '@/app/admin/providers/actions';

vi.mock('@/lib/auth', () => ({
  requireAdmin: vi.fn(),
}));
vi.mock('@/lib/audit', () => ({
  AuditAction: {
    PROVIDER_ENABLED: 'provider.enabled',
    PROVIDER_DISABLED: 'provider.disabled',
  },
  logAudit: vi.fn(),
}));
vi.mock('@/lib/providers/global-policy', () => ({
  setProviderGlobalEnabled: vi.fn(),
}));
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

function form(providerId: string, enabled: boolean) {
  const data = new FormData();
  data.set('providerId', providerId);
  data.set('enabled', String(enabled));
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireAdmin).mockResolvedValue({
    id: 'admin-1',
    displayName: 'Admin',
    role: 'ADMIN',
  } as never);
  vi.mocked(setProviderGlobalEnabled).mockResolvedValue({} as never);
});

describe('setProviderGlobalEnabledAction', () => {
  it('disables a catalog provider, audits it, and revalidates both surfaces', async () => {
    await setProviderGlobalEnabledAction(form('openai', false));

    expect(requireAdmin).toHaveBeenCalledTimes(1);
    expect(setProviderGlobalEnabled).toHaveBeenCalledWith('openai', false);
    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.PROVIDER_DISABLED,
        actorId: 'admin-1',
        targetType: 'provider',
        targetId: 'openai',
        targetName: 'OpenAI',
      })
    );
    expect(revalidatePath).toHaveBeenCalledWith('/admin/providers');
    expect(revalidatePath).toHaveBeenCalledWith('/settings/providers');
  });

  it('enables a catalog provider with the matching audit action', async () => {
    await setProviderGlobalEnabledAction(form('openai', true));

    expect(setProviderGlobalEnabled).toHaveBeenCalledWith('openai', true);
    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.PROVIDER_ENABLED,
        metadata: { enabled: true },
      })
    );
  });

  it('ignores provider IDs outside the catalog', async () => {
    await setProviderGlobalEnabledAction(form('retired-provider', false));

    expect(setProviderGlobalEnabled).not.toHaveBeenCalled();
    expect(logAudit).not.toHaveBeenCalled();
  });
});

'use server';

import { revalidatePath } from 'next/cache';
import { AuditAction, logAudit } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth';
import { setProviderGlobalEnabled } from '@/lib/providers/global-policy';
import { getCatalogEntry } from '@/lib/providers/registry/catalog';

/**
 * Toggle a provider's instance-wide availability. The catalog is authoritative,
 * so unknown IDs are ignored rather than creating stray registry rows.
 */
export async function setProviderGlobalEnabledAction(formData: FormData): Promise<void> {
  const actor = await requireAdmin();
  const providerId = String(formData.get('providerId') ?? '');
  const enabled = formData.get('enabled') === 'true';

  const entry = getCatalogEntry(providerId);
  if (!entry) return;

  await setProviderGlobalEnabled(providerId, enabled);

  await logAudit({
    action: enabled ? AuditAction.PROVIDER_ENABLED : AuditAction.PROVIDER_DISABLED,
    actorId: actor.id,
    actorName: actor.displayName,
    targetType: 'provider',
    targetId: providerId,
    targetName: entry.name,
    metadata: { enabled },
  });

  revalidatePath('/admin/providers');
  revalidatePath('/admin');
  revalidatePath('/settings/providers');
}

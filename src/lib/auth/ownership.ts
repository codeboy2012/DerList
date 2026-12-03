import { Role } from '@prisma/client';
import { AuditAction, logAudit } from '@/lib/audit';
import { normalizeEmail } from '@/lib/auth/identity';
import { prisma } from '@/lib/prisma';

/**
 * The instance owner is the single account that controls the instance.
 *
 * It can arrive in three supported ways: the seeded `ADMIN_*` account, the
 * address in `INSTANCE_OWNER_EMAIL` when it registers, and the Admin → Users
 * transfer action. Only the transfer can move an existing ownership, so the
 * first two never overwrite an owner.
 */

/** The address configured to become the instance owner, if any. */
export function configuredOwnerEmail(): string | null {
  const email = process.env.INSTANCE_OWNER_EMAIL?.trim();
  return email ? normalizeEmail(email) : null;
}

/** True while no account holds the OWNER role. */
export async function isOwnerVacant(): Promise<boolean> {
  const owners = await prisma.user.count({ where: { role: Role.OWNER } });
  return owners === 0;
}

/**
 * Give the configured address the OWNER role while the role is vacant.
 *
 * Registration covers a new account; this covers an instance whose account
 * already exists, where the address can never register again. It runs on every
 * password and OAuth sign-in, and does no database work at all when
 * `INSTANCE_OWNER_EMAIL` is unset or an owner already exists.
 */
export async function claimConfiguredOwnership(userId: string): Promise<boolean> {
  const ownerEmail = configuredOwnerEmail();
  if (!ownerEmail) return false;
  if (!(await isOwnerVacant())) return false;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true },
  });
  if (!user || normalizeEmail(user.email) !== ownerEmail) return false;

  await prisma.user.update({ where: { id: user.id }, data: { role: Role.OWNER } });

  await logAudit({
    action: AuditAction.USER_OWNERSHIP_TRANSFERRED,
    actorId: user.id,
    targetType: 'user',
    targetId: user.id,
    targetName: user.email,
    metadata: { reason: 'INSTANCE_OWNER_EMAIL', previousOwnerId: null, newOwnerId: user.id },
  });

  return true;
}

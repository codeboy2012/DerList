/**
 * Global provider policy.
 *
 * `ProviderRegistry` is the instance-wide availability list. A provider without
 * a row is available (the catalog is the default), and `enabled: false` takes it
 * out of every user-facing list and stops it from being added or used. Account
 * configurations and secrets are intentionally left untouched so an operator can
 * re-enable a provider without asking users to reconnect it.
 */

import type { Prisma, ProviderCategory } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getCatalogEntry, type CatalogEntry } from './registry/catalog';

export type GlobalProviderStates = ReadonlyMap<string, boolean>;

/** True unless the registry explicitly disables the provider. */
export function isProviderEnabledByPolicy(
  providerId: string,
  states: GlobalProviderStates
): boolean {
  return states.get(providerId) !== false;
}

/** Read every explicit registry decision, for admin and settings rendering. */
export async function getProviderGlobalStates(): Promise<Map<string, boolean>> {
  const rows = await prisma.providerRegistry.findMany({
    select: { providerId: true, enabled: true },
  });
  return new Map(rows.map((row) => [row.providerId, row.enabled]));
}

/** Convenience check for code paths that only need one provider's state. */
export async function isProviderGloballyEnabled(providerId: string): Promise<boolean> {
  const row = await prisma.providerRegistry.findUnique({
    where: { providerId },
    select: { enabled: true },
  });
  return row?.enabled !== false;
}

/** Return the subset of configured providers that the operator still allows. */
export async function filterGloballyEnabledConfigs<T extends { providerId: string }>(
  configs: T[]
): Promise<T[]> {
  if (configs.length === 0) return configs;

  const disabled = await getGloballyDisabledProviderIds(configs.map((config) => config.providerId));
  return configs.filter((config) => !disabled.has(config.providerId));
}

/** Return the subset of catalog entries that the operator still allows. */
export function filterCatalogByGlobalPolicy<T extends { id: string }>(
  entries: T[],
  states: GlobalProviderStates
): T[] {
  return entries.filter((entry) => isProviderEnabledByPolicy(entry.id, states));
}

export async function getGloballyDisabledProviderIds(
  providerIds: readonly string[]
): Promise<Set<string>> {
  const uniqueIds = [...new Set(providerIds)];
  if (uniqueIds.length === 0) return new Set();

  const rows = await prisma.providerRegistry.findMany({
    where: { enabled: false, providerId: { in: uniqueIds } },
    select: { providerId: true },
  });
  return new Set(rows.map((row) => row.providerId));
}

export function providerGloballyDisabledMessage(providerId: string): string {
  const name = getCatalogEntry(providerId)?.name ?? providerId;
  return `${name} is currently disabled by the instance administrator.`;
}

export class ProviderGloballyDisabledError extends Error {
  readonly providerId: string;

  constructor(providerId: string) {
    super(providerGloballyDisabledMessage(providerId));
    this.name = 'ProviderGloballyDisabledError';
    this.providerId = providerId;
  }
}

export async function assertProviderGloballyEnabled(providerId: string): Promise<void> {
  if (!(await isProviderGloballyEnabled(providerId))) {
    throw new ProviderGloballyDisabledError(providerId);
  }
}

/**
 * Persist an operator decision. Only catalog providers can be toggled so a
 * typo or stale form cannot create an arbitrary registry row.
 */
export async function setProviderGlobalEnabled(providerId: string, enabled: boolean) {
  const entry = getCatalogEntry(providerId);
  if (!entry) throw new Error(`Unknown provider: ${providerId}`);

  const metadata = {
    providerId,
    enabled,
    name: entry.name,
    description: entry.description,
    category: providerCategory(entry),
    homepage: entry.website,
    documentation: entry.apiKeyUrl ?? null,
    configSchema: toJson({
      required: entry.requiredConfig,
      optional: entry.optionalConfig ?? [],
    }),
    features: toJson(
      Object.entries(entry.capabilities ?? {})
        .filter(([, supported]) => supported)
        .map(([feature]) => feature)
    ),
    pricing: toJson({
      free: Boolean(entry.free),
      freeTier: entry.freeTier ?? null,
    }),
    metadata: toJson({
      recommended: Boolean(entry.recommended),
      source: 'catalog',
    }),
  } satisfies Prisma.ProviderRegistryUncheckedCreateInput;

  return prisma.providerRegistry.upsert({
    where: { providerId },
    create: metadata,
    update: {
      enabled,
      name: metadata.name,
      description: metadata.description,
      category: metadata.category,
      homepage: metadata.homepage,
      documentation: metadata.documentation,
    },
  });
}

function providerCategory(entry: CatalogEntry): ProviderCategory {
  switch (entry.category) {
    case 'ai':
      return 'AI';
    case 'search':
      return 'SHOPPING_SEARCH';
    case 'price':
      return 'PRICE';
    default:
      throw new Error(`Catalog category "${entry.category}" has no registry category.`);
  }
}

/** Prisma accepts JSON values only; drop undefined optional fields. */
function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

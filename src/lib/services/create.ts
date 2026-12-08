/**
 * Service Factory
 *
 * Creates the services used by provider settings routes.
 */

import { getProviderManager } from '@/lib/providers';
import { ProviderSettingsService } from './provider-settings';

export function createServices() {
  const providers = getProviderManager();

  return {
    providerSettings: new ProviderSettingsService(providers),
  };
}

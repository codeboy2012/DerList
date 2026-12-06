'use client';

/**
 * FeatureRouting — Visual UI for choosing which provider powers each feature.
 */
import { useState } from 'react';
import { GlassButton } from '@zakisheriff/liquid-glass';
import { Loader2, Save } from 'lucide-react';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';

const FEATURES = [
  {
    id: 'aiChat',
    label: 'AI Chat',
    description: 'Shopping assistant conversations',
    category: 'AI',
  },
  {
    id: 'aiAutoFill',
    label: 'AI Auto Fill',
    description: 'Product enrichment & research',
    category: 'AI',
  },
  {
    id: 'aiOrganizer',
    label: 'AI Organizer',
    description: 'Wishlist cleanup & categorization',
    category: 'AI',
  },
  {
    id: 'productSearch',
    label: 'Product Research',
    description: 'Web search for product data',
    category: 'SHOPPING_SEARCH',
  },
  {
    id: 'shoppingSearch',
    label: 'Shopping Prices',
    description: 'Retailer price comparison',
    category: 'SHOPPING_SEARCH',
  },
  {
    id: 'imageSearch',
    label: 'Image Search',
    description: 'Product image collection',
    category: 'SHOPPING_SEARCH',
  },
  {
    id: 'priceTracking',
    label: 'Price History',
    description: 'Historical pricing & alerts',
    category: 'PRICE',
  },
  {
    id: 'duplicateDetection',
    label: 'Duplicate Detection',
    description: 'Find duplicate products',
    category: 'AI',
  },
  {
    id: 'productSummaries',
    label: 'Product Summaries',
    description: 'Generate descriptions & SEO',
    category: 'AI',
  },
] as const;

interface FeatureRoutingProps {
  routing: Record<string, string>;
  providers: {
    id: string;
    name: string;
    category: string;
    enabled: boolean;
    globallyDisabled: boolean;
    lastStatus: string;
  }[];
}

export function FeatureRouting({ routing, providers }: FeatureRoutingProps) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of FEATURES) {
      init[f.id] = routing[f.id] || '';
    }
    return init;
  });
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const usableProviders = providers.filter(
    (p) => p.enabled && !p.globallyDisabled && p.lastStatus !== 'UNHEALTHY'
  );

  const getProvidersForCategory = (category: string) => {
    // AI features can use AI providers; search features can use search providers
    if (category === 'AI') return usableProviders.filter((p) => p.category === 'AI');
    if (category === 'SHOPPING_SEARCH')
      return usableProviders.filter((p) => p.category === 'SHOPPING_SEARCH' || p.category === 'AI');
    if (category === 'PRICE') return usableProviders.filter((p) => p.category === 'PRICE');
    return usableProviders;
  };

  const blockedCount = providers.length - usableProviders.length;

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings/feature-routing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routing: values }),
      });
      const data = await res.json();
      if (data.success) toast.success('Feature routing saved');
      else toast.error(data.error || 'Failed to save');
    } catch {
      toast.error('Network error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassPanel padding="20px" radius="16px" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold">Feature Routing</h2>
          <p className="text-muted-foreground mt-0.5 text-xs">
            Choose which provider powers each feature. Models are picked for the task automatically;
            set a model on a provider to override.
          </p>
          {blockedCount > 0 && (
            <p className="text-danger/90 mt-1 text-[11px]">
              {blockedCount === 1 ? '1 provider is' : `${blockedCount} providers are`} excluded
              because {blockedCount === 1 ? 'it is' : 'they are'} unavailable — disabled here,
              disabled by an administrator, or failed the last test.
            </p>
          )}
        </div>
        <GlassButton
          variant="clear"
          size="sm"
          onClick={handleSave}
          disabled={saving}
          icon={
            saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )
          }
        >
          Save
        </GlassButton>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => {
          const available = getProvidersForCategory(feature.category);
          return (
            <div key={feature.id} className="space-y-1.5">
              <label htmlFor={`feature-${feature.id}`} className="text-sm font-medium">
                {feature.label}
              </label>
              <Select
                id={`feature-${feature.id}`}
                value={values[feature.id] || ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [feature.id]: e.target.value }))}
              >
                <option value="">Auto (Default)</option>
                {available.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <p className="text-muted-foreground text-[10px]">{feature.description}</p>
            </div>
          );
        })}
      </div>
    </GlassPanel>
  );
}

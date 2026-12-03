import Image from 'next/image';
import { Settings2 } from 'lucide-react';
import { cn } from '@/utils/cn';
import { PROVIDER_BRAND_ICONS } from './brand-icons';

/**
 * ProviderBrandIcon — renders a provider's real brand mark from /public,
 * falling back to the generic settings glyph for unknown providers.
 */
export function ProviderBrandIcon({
  providerId,
  className,
}: {
  providerId: string;
  className?: string;
}) {
  const asset = PROVIDER_BRAND_ICONS[providerId];

  if (!asset) {
    return <Settings2 className={className} aria-hidden />;
  }

  return (
    <Image
      src={asset.src}
      alt=""
      aria-hidden
      width={40}
      height={40}
      unoptimized
      className={cn('object-contain', asset.invert && 'invert', className)}
    />
  );
}

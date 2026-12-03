import Image from 'next/image';
import { cn } from '@/utils/cn';

interface LogoProps {
  /** Size variant. */
  size?: 'sm' | 'md' | 'lg';
  /** Additional classes. */
  className?: string;
  /** Show the text label next to the icon. */
  showText?: boolean;
}

const markSizes = {
  sm: 'h-6 w-6',
  md: 'h-8 w-8',
  lg: 'h-12 w-12',
};

const logoHeights = {
  sm: 'h-6',
  md: 'h-8',
  lg: 'h-12',
};

const logoSizes = {
  sm: '110px',
  md: '140px',
  lg: '210px',
};

/**
 * BrandMark — the DerList app icon without the wordmark.
 *
 * The transparent source is used here so callers can place the mark on their
 * own surface. The favicon/PWA assets are cut out the same way.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/derlist-mark.webp"
      alt=""
      width={512}
      height={512}
      sizes="64px"
      loading="eager"
      unoptimized
      className={cn('h-full w-auto', className)}
    />
  );
}

/**
 * DerList lockup with the new gradient wordmark.
 */
export function Logo({ size = 'md', className, showText = true }: LogoProps) {
  if (!showText) {
    return <LogoIcon size={size} className={className} />;
  }

  return (
    <span className={cn('inline-flex items-center', className)}>
      <Image
        src="/brand/derlist-lockup.webp"
        alt="DerList"
        width={1600}
        height={382}
        sizes={logoSizes[size]}
        loading="eager"
        unoptimized
        className={cn('w-auto', logoHeights[size])}
      />
    </span>
  );
}

/**
 * Icon-only version of the logo (no text).
 */
export function LogoIcon({ size = 'md', className }: Omit<LogoProps, 'showText'>) {
  return (
    <span
      role="img"
      aria-label="DerList"
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-lg',
        markSizes[size],
        className
      )}
    >
      <Image
        src="/icons/icon-192.png"
        alt=""
        width={192}
        height={192}
        sizes="64px"
        loading="eager"
        unoptimized
        className="h-full w-full object-contain"
      />
    </span>
  );
}

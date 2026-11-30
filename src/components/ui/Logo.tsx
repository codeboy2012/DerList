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
  sm: 'h-6 w-6 text-[11px]',
  md: 'h-8 w-8 text-sm',
  lg: 'h-12 w-12 text-xl',
};

/**
 * DerList wordmark with a compact ember monogram that stays legible on dark
 * surfaces without shipping a raster logo in the header.
 */
export function Logo({ size = 'md', className, showText = true }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span
        aria-hidden
        className={cn(
          'bg-accent text-accent-foreground flex shrink-0 items-center justify-center rounded-md font-bold tracking-[-0.04em]',
          markSizes[size]
        )}
      >
        D
      </span>
      {showText && (
        <span className="text-foreground text-[17px] leading-none font-semibold tracking-[-0.02em]">
          DerList
        </span>
      )}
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
        'bg-accent text-accent-foreground flex items-center justify-center rounded-md font-bold tracking-[-0.04em]',
        markSizes[size],
        className
      )}
    >
      D
    </span>
  );
}

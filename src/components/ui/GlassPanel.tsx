'use client';

import type { CSSProperties, ReactNode } from 'react';
import { GlassCard } from '@zakisheriff/liquid-glass';
import { cn } from '@/utils/cn';

interface GlassPanelProps {
  children: ReactNode;
  className?: string;
  /** Inner padding. Defaults to none so card headers own the rhythm. */
  padding?: string;
  radius?: string;
  tint?: string;
  style?: CSSProperties;
}

/**
 * GlassPanel — a Liquid Glass surface matching the app's card rhythm.
 *
 * The library's GlassCard owns the rim and refraction; this wrapper only
 * supplies the app's spacing, radius and clipping so it can stand in for the
 * plain <Card> on settings screens. The `derlist-glass-panel` class removes
 * the library's hairline rim so settings cards read as flat dark surfaces.
 */
export function GlassPanel({
  children,
  className,
  padding = '0px',
  radius = '20px',
  tint,
  style,
}: GlassPanelProps) {
  return (
    <GlassCard
      padding={padding}
      radius={radius}
      tint={tint}
      className={cn('derlist-glass-panel overflow-hidden', className)}
      style={style}
    >
      {children}
    </GlassCard>
  );
}

'use client';

import type { CSSProperties } from 'react';
import { usePreferences } from '@/components/preferences/PreferencesProvider';

/**
 * Deterministic flakes keep the decoration stable across re-renders and avoid
 * a Math.random() hydration mismatch.
 */
const FLAKES = Array.from({ length: 64 }, (_, index) => {
  const random = (seed: number) => {
    const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  };

  return {
    left: random(index + 1) * 100,
    size: 2 + random(index + 11) * 4,
    duration: 10 + random(index + 21) * 12,
    delay: -random(index + 31) * 22,
    drift: (random(index + 41) - 0.5) * 90,
    opacity: 0.3 + random(index + 51) * 0.55,
  };
});

/**
 * SeasonalEffects — decorative snowfall and ambient holiday light.
 *
 * Purely presentational: it never receives pointer events, is hidden from
 * assistive technology, and disappears when the seasonal theme is off or the
 * visitor asks for reduced motion.
 */
export function SeasonalEffects() {
  const { preferences } = usePreferences();
  const season = preferences.seasonal;

  if (season === 'none') return null;

  return (
    <div className="derlist-season" data-season={season} aria-hidden="true">
      <div className="derlist-season__aurora" />
      <div className="derlist-season__snow">
        {FLAKES.map((flake, index) => (
          <span
            key={index}
            className="derlist-season__flake"
            style={
              {
                left: `${flake.left}%`,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                opacity: flake.opacity,
                animationDuration: `${flake.duration}s`,
                animationDelay: `${flake.delay}s`,
                '--drift': `${flake.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}

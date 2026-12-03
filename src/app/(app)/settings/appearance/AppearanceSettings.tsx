'use client';

import { GlassButton, GlassSegmented, GlassSwitch } from '@zakisheriff/liquid-glass';
import { Eye, Focus, Monitor, Snowflake, Sparkles, Waves } from 'lucide-react';
import { cn } from '@/utils/cn';
import {
  ACCENT_KEYS,
  ACCENT_PALETTE,
  type AccentKey,
  type GlassMode,
  type SeasonalTheme,
} from '@/lib/preferences/local-settings';
import { CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { usePreferences } from '@/components/preferences/PreferencesProvider';

const glassOptions: Array<{ value: GlassMode; label: string; hint: string }> = [
  { value: 'off', label: 'Off', hint: 'Solid panels' },
  { value: 'subtle', label: 'Subtle', hint: 'Default glass' },
  { value: 'full', label: 'Liquid Glass', hint: 'Deep blur + glow' },
];

const seasonalOptions: Array<{ value: SeasonalTheme; label: string; hint: string }> = [
  { value: 'none', label: 'None', hint: 'No seasonal decoration.' },
  {
    value: 'christmas',
    label: 'Christmas',
    hint: 'Falling snow with warm red, green and gold light. Pairs with the Holly and Pine accents.',
  },
  {
    value: 'winter',
    label: 'Winter',
    hint: 'Quiet snowfall with icy blue and violet light.',
  },
];

export function AppearanceSettings() {
  const { preferences, setPreference, resetPreferences } = usePreferences();
  const glassIndex = Math.max(
    0,
    glassOptions.findIndex((option) => option.value === preferences.glass)
  );
  const seasonalIndex = Math.max(
    0,
    seasonalOptions.findIndex((option) => option.value === preferences.seasonal)
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-foreground text-base font-semibold">Appearance &amp; local settings</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          DerList is dark-only. Accent, display, motion and privacy settings are stored on this
          device only.
        </p>
      </div>

      {/* Accent */}
      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Sparkles className="text-accent h-4 w-4" aria-hidden />
            Accent colour
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2.5">
            {ACCENT_KEYS.map((key: AccentKey) => {
              const palette = ACCENT_PALETTE[key];
              const active = preferences.accent === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreference('accent', key)}
                  aria-label={palette.label}
                  aria-pressed={active}
                  title={palette.label}
                  className={cn(
                    'h-9 w-9 rounded-full border-2 transition-transform',
                    active ? 'border-foreground scale-110' : 'border-transparent hover:scale-105'
                  )}
                  style={{ backgroundColor: palette.accent }}
                />
              );
            })}
          </div>
          <p className="text-muted-foreground mt-3 text-xs">
            {ACCENT_PALETTE[preferences.accent].label}
          </p>
        </CardContent>
      </GlassPanel>

      {/* Seasonal theme */}
      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Snowflake className="text-accent h-4 w-4" aria-hidden />
            Seasonal theme
          </CardTitle>
        </CardHeader>
        <CardContent>
          <GlassSegmented
            options={seasonalOptions.map((option) => option.label)}
            value={seasonalIndex}
            onChange={(index) => {
              const option = seasonalOptions[index];
              if (option) setPreference('seasonal', option.value);
            }}
            aria-label="Seasonal theme"
          />
          <p className="text-muted-foreground mt-3 text-xs">
            {seasonalOptions[seasonalIndex].hint}
          </p>
        </CardContent>
      </GlassPanel>

      {/* Liquid Glass */}
      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Waves className="text-accent h-4 w-4" aria-hidden />
            Liquid Glass
          </CardTitle>
        </CardHeader>
        <CardContent>
          <GlassSegmented
            options={glassOptions.map((option) => option.label)}
            value={glassIndex}
            onChange={(index) => {
              const option = glassOptions[index];
              if (option) setPreference('glass', option.value);
            }}
            aria-label="Liquid Glass intensity"
          />
          <p className="text-muted-foreground mt-3 text-xs">{glassOptions[glassIndex].hint}</p>
        </CardContent>
      </GlassPanel>

      {/* Display */}
      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Monitor className="text-accent h-4 w-4" aria-hidden />
            Display
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1">
          <ToggleRow
            label="True black (OLED)"
            hint="Pure #000 surfaces instead of midnight ink."
            checked={preferences.oled}
            onChange={(value) => setPreference('oled', value)}
          />
        </CardContent>
      </GlassPanel>

      {/* Accessibility */}
      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Focus className="text-accent h-4 w-4" aria-hidden />
            Accessibility
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1">
          <ToggleRow
            label="Reduce motion"
            hint="Disable page and hover animations."
            checked={preferences.reduceMotion}
            onChange={(value) => setPreference('reduceMotion', value)}
          />
          <ToggleRow
            label="Reduce transparency"
            hint="Replace blurred glass surfaces with solid panels."
            checked={preferences.reduceTransparency}
            onChange={(value) => setPreference('reduceTransparency', value)}
          />
          <ToggleRow
            label="Always show focus rings"
            hint="Keep focus outlines visible for mouse users too."
            checked={preferences.alwaysShowFocus}
            onChange={(value) => setPreference('alwaysShowFocus', value)}
          />
        </CardContent>
      </GlassPanel>

      {/* Local privacy */}
      <GlassPanel>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Eye className="text-accent h-4 w-4" aria-hidden />
            Screen privacy
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1">
          <ToggleRow
            label="Blur product images"
            hint="Images stay blurred until you hover them."
            checked={preferences.blurImages}
            onChange={(value) => setPreference('blurImages', value)}
          />
          <ToggleRow
            label="Blur prices"
            hint="Hide prices while sharing your screen."
            checked={preferences.hidePrices}
            onChange={(value) => setPreference('hidePrices', value)}
          />
        </CardContent>
      </GlassPanel>

      <div className="flex items-center gap-3">
        <GlassButton variant="clear" size="sm" onClick={resetPreferences}>
          Reset to defaults
        </GlassButton>
        <span className="text-muted-foreground text-xs">Changes save automatically.</span>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="hover:bg-surface/40 flex items-center justify-between gap-4 rounded-lg px-2 py-3 transition-colors">
      <span className="flex flex-col gap-0.5">
        <span className="text-foreground text-sm font-medium">{label}</span>
        <span className="text-muted-foreground text-xs">{hint}</span>
      </span>
      <GlassSwitch
        checked={checked}
        onChange={onChange}
        aria-label={label}
        tint="var(--accent)"
        className="shrink-0"
      />
    </div>
  );
}

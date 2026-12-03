/**
 * Local preferences — device-scoped appearance, accessibility and privacy
 * settings.
 *
 * These deliberately live in `localStorage`, not the database: they describe
 * how DerList looks on *this* device (accent, glass, motion) and are not part
 * of the user's account data. There is exactly one store for them, so they
 * never duplicate server-side settings. The interface is dark-only.
 */

export type GlassMode = 'off' | 'subtle' | 'full';
export type SeasonalTheme = 'none' | 'christmas' | 'winter';
export type AccentKey =
  'violet' | 'holly' | 'pine' | 'olive' | 'teal' | 'plum' | 'ochre' | 'graphite';

export interface LocalPreferences {
  /** Accent colour used across the app. */
  accent: AccentKey;
  /** Optional seasonal decoration (snowfall and festive ambient light). */
  seasonal: SeasonalTheme;
  /** Pure-black surfaces for OLED displays. */
  oled: boolean;
  /** Liquid Glass intensity for panels, headers and cards. */
  glass: GlassMode;
  /** Disable non-essential animation. */
  reduceMotion: boolean;
  /** Disable backdrop blur / translucency. */
  reduceTransparency: boolean;
  /** Always render focus rings, not just for keyboard users. */
  alwaysShowFocus: boolean;
  /** Blur product images until hovered (screen-sharing privacy). */
  blurImages: boolean;
  /** Blur prices until hovered (screen-sharing privacy). */
  hidePrices: boolean;
}

export const PREFERENCES_STORAGE_KEY = 'derlist.preferences.v1';

export const DEFAULT_PREFERENCES: LocalPreferences = {
  accent: 'violet',
  seasonal: 'none',
  oled: false,
  glass: 'off',
  reduceMotion: false,
  reduceTransparency: false,
  alwaysShowFocus: false,
  blurImages: false,
  hidePrices: false,
};

export const ACCENT_PALETTE: Record<
  AccentKey,
  { label: string; accent: string; hover: string; glow: string }
> = {
  violet: {
    label: 'Violet',
    accent: '#8b5cf6',
    hover: '#7c3aed',
    glow: 'rgba(139, 92, 246, 0.22)',
  },
  holly: { label: 'Holly', accent: '#ef4444', hover: '#f87171', glow: 'rgba(239, 68, 68, 0.18)' },
  pine: { label: 'Pine', accent: '#34d399', hover: '#6ee7b7', glow: 'rgba(52, 211, 153, 0.16)' },
  olive: { label: 'Olive', accent: '#a9c47f', hover: '#bdd694', glow: 'rgba(169, 196, 127, 0.16)' },
  teal: { label: 'Teal', accent: '#4fd1c5', hover: '#6ee7de', glow: 'rgba(79, 209, 197, 0.16)' },
  plum: { label: 'Plum', accent: '#e09ac2', hover: '#eeb3d3', glow: 'rgba(224, 154, 194, 0.16)' },
  ochre: { label: 'Ochre', accent: '#e7b56f', hover: '#f0c98f', glow: 'rgba(231, 181, 111, 0.16)' },
  graphite: {
    label: 'Graphite',
    accent: '#b6c0cc',
    hover: '#cbd3dc',
    glow: 'rgba(182, 192, 204, 0.16)',
  },
};

export const ACCENT_KEYS = Object.keys(ACCENT_PALETTE) as AccentKey[];

/** Merge stored values onto defaults, discarding anything unexpected. */
export function normalizePreferences(input: unknown): LocalPreferences {
  if (!input || typeof input !== 'object') return { ...DEFAULT_PREFERENCES };
  const raw = input as Record<string, unknown>;
  const bool = (key: keyof LocalPreferences) =>
    typeof raw[key] === 'boolean' ? (raw[key] as boolean) : (DEFAULT_PREFERENCES[key] as boolean);

  const glass: GlassMode =
    raw.glass === 'off' || raw.glass === 'subtle' || raw.glass === 'full'
      ? raw.glass
      : DEFAULT_PREFERENCES.glass;
  const accent: AccentKey =
    typeof raw.accent === 'string' && (ACCENT_KEYS as string[]).includes(raw.accent)
      ? (raw.accent as AccentKey)
      : DEFAULT_PREFERENCES.accent;
  const seasonal: SeasonalTheme =
    raw.seasonal === 'christmas' || raw.seasonal === 'winter' ? raw.seasonal : 'none';

  return {
    accent,
    seasonal,
    glass,
    oled: bool('oled'),
    reduceMotion: bool('reduceMotion'),
    reduceTransparency: bool('reduceTransparency'),
    alwaysShowFocus: bool('alwaysShowFocus'),
    blurImages: bool('blurImages'),
    hidePrices: bool('hidePrices'),
  };
}

export function readPreferences(): LocalPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFERENCES };
  try {
    const stored = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    return normalizePreferences(stored ? JSON.parse(stored) : null);
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function writePreferences(preferences: LocalPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Storage can be unavailable (private mode, quota) — preferences stay
    // applied for the current page load only.
  }
}

/**
 * Push preferences onto the document so CSS can react to them.
 *
 * `data-*` attributes cover structural switches (glass, motion), while the
 * accent palette is written as CSS custom properties.
 */
export function applyPreferences(preferences: LocalPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const palette = ACCENT_PALETTE[preferences.accent] ?? ACCENT_PALETTE.violet;

  root.dataset.oled = String(preferences.oled);
  root.dataset.season = preferences.seasonal;
  root.dataset.glass = preferences.glass;
  root.dataset.motion = preferences.reduceMotion ? 'reduced' : 'full';
  root.dataset.transparency = preferences.reduceTransparency ? 'reduced' : 'full';
  root.dataset.focus = preferences.alwaysShowFocus ? 'always' : 'auto';
  root.dataset.blurImages = String(preferences.blurImages);
  root.dataset.hidePrices = String(preferences.hidePrices);

  root.style.setProperty('--accent', palette.accent);
  root.style.setProperty('--accent-hover', palette.hover);
  root.style.setProperty('--ring', palette.accent);
  root.style.setProperty('--accent-glow', palette.glow);
}

/**
 * Inline script that applies stored preferences before first paint so the app
 * never flashes stale appearance settings. Kept as a string so it can run
 * synchronously in <head>.
 */
export const PREFERENCES_BOOT_SCRIPT = `
(function(){
  try {
    var key = '${PREFERENCES_STORAGE_KEY}';
    var defaults = ${JSON.stringify(DEFAULT_PREFERENCES)};
    var palette = ${JSON.stringify(ACCENT_PALETTE)};
    var stored = window.localStorage.getItem(key);
    var p = stored ? Object.assign({}, defaults, JSON.parse(stored)) : defaults;
    var root = document.documentElement;
    root.dataset.oled = String(!!p.oled);
    root.dataset.season = p.seasonal || 'none';
    root.dataset.glass = p.glass || 'off';
    root.dataset.motion = p.reduceMotion ? 'reduced' : 'full';
    root.dataset.transparency = p.reduceTransparency ? 'reduced' : 'full';
    root.dataset.focus = p.alwaysShowFocus ? 'always' : 'auto';
    root.dataset.blurImages = String(!!p.blurImages);
    root.dataset.hidePrices = String(!!p.hidePrices);
    var a = palette[p.accent] || palette.violet;
    root.style.setProperty('--accent', a.accent);
    root.style.setProperty('--accent-hover', a.hover);
    root.style.setProperty('--ring', a.accent);
    root.style.setProperty('--accent-glow', a.glow);
  } catch (e) {}
})();
`.trim();

// ─────────────────────────────────────────────────────────────────────────────
// Tiny external store
// ─────────────────────────────────────────────────────────────────────────────
// `useSyncExternalStore` lets components read localStorage without rendering a
// mismatched first paint or calling setState inside an effect. The boot script
// above handles the pre-paint case; this keeps React in sync afterwards.

const listeners = new Set<() => void>();
let cachedPreferences: LocalPreferences | null = null;

/** Server snapshot is always the defaults — hydration then swaps in stored values. */
const SERVER_SNAPSHOT: LocalPreferences = { ...DEFAULT_PREFERENCES };

export function getPreferencesSnapshot(): LocalPreferences {
  if (cachedPreferences === null) {
    cachedPreferences = readPreferences();
  }
  return cachedPreferences;
}

export function getPreferencesServerSnapshot(): LocalPreferences {
  return SERVER_SNAPSHOT;
}

export function subscribeToPreferences(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== PREFERENCES_STORAGE_KEY && event.key !== null) return;
    cachedPreferences = readPreferences();
    applyPreferences(cachedPreferences);
    listeners.forEach((notify) => notify());
  };

  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Persist, apply and notify React in one step. */
export function updatePreferences(next: LocalPreferences): void {
  const normalized = normalizePreferences(next);
  cachedPreferences = normalized;
  writePreferences(normalized);
  applyPreferences(normalized);
  listeners.forEach((notify) => notify());
}

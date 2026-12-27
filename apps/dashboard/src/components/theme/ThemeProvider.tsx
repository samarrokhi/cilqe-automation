'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ThemeMode = 'dark' | 'light' | 'system';
export type ThemePreset = 'cilqe-emerald' | 'studio-graphite' | 'cobalt-ops' | 'atelier-stone';
export type ThemeDensity = 'compact' | 'comfortable' | 'sharp';

export interface ThemePreferences {
  readonly mode: ThemeMode;
  readonly preset: ThemePreset;
  readonly density: ThemeDensity;
}

export const THEME_STORAGE_KEY = 'cilqe-ui-preferences';

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  mode: 'dark',
  preset: 'cilqe-emerald',
  density: 'compact',
};

export const THEME_MODES: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
];

export const THEME_PRESETS: ReadonlyArray<{
  value: ThemePreset;
  label: string;
  description: string;
  swatches: readonly [string, string, string];
}> = [
  {
    value: 'cilqe-emerald',
    label: 'Cilqe Emerald',
    description: 'Deep slate & emerald',
    swatches: ['#0f172a', '#10b981', '#334155'],
  },
  {
    value: 'studio-graphite',
    label: 'Studio Graphite',
    description: 'Neutral zinc monochrome',
    swatches: ['#18181b', '#e4e4e7', '#52525b'],
  },
  {
    value: 'cobalt-ops',
    label: 'Cobalt Ops',
    description: 'Crisp slate & electric indigo',
    swatches: ['#0f172a', '#6366f1', '#334155'],
  },
  {
    value: 'atelier-stone',
    label: 'Atelier Stone',
    description: 'Warm stone & craft copper',
    swatches: ['#1c1917', '#d97706', '#57534e'],
  },
];

export const THEME_DENSITIES: ReadonlyArray<{
  value: ThemeDensity;
  label: string;
  radiusLabel: string;
}> = [
  { value: 'compact', label: 'Studio Compact', radiusLabel: '6px' },
  { value: 'comfortable', label: 'Balanced', radiusLabel: '8px' },
  { value: 'sharp', label: 'Sharp', radiusLabel: '4px' },
];

const VALID_MODES = new Set<ThemeMode>(['dark', 'light', 'system']);
const VALID_PRESETS = new Set<ThemePreset>([
  'cilqe-emerald',
  'studio-graphite',
  'cobalt-ops',
  'atelier-stone',
]);
const VALID_DENSITIES = new Set<ThemeDensity>(['compact', 'comfortable', 'sharp']);

function sanitizePreferences(raw: unknown): ThemePreferences {
  if (!raw || typeof raw !== 'object') return DEFAULT_THEME_PREFERENCES;
  const obj = raw as Record<string, unknown>;
  const mode =
    typeof obj.mode === 'string' && VALID_MODES.has(obj.mode as ThemeMode)
      ? (obj.mode as ThemeMode)
      : DEFAULT_THEME_PREFERENCES.mode;
  const preset =
    typeof obj.preset === 'string' && VALID_PRESETS.has(obj.preset as ThemePreset)
      ? (obj.preset as ThemePreset)
      : DEFAULT_THEME_PREFERENCES.preset;
  const density =
    typeof obj.density === 'string' && VALID_DENSITIES.has(obj.density as ThemeDensity)
      ? (obj.density as ThemeDensity)
      : DEFAULT_THEME_PREFERENCES.density;
  return { mode, preset, density };
}

function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyPreferencesToDom(prefs: ThemePreferences): 'dark' | 'light' {
  const resolved: 'dark' | 'light' = resolveIsDark(prefs.mode) ? 'dark' : 'light';
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
  root.setAttribute('data-theme', prefs.preset);
  root.setAttribute('data-density', prefs.density);
  return resolved;
}

interface ThemeContextValue {
  readonly preferences: ThemePreferences;
  readonly resolvedMode: 'dark' | 'light';
  readonly setMode: (mode: ThemeMode) => void;
  readonly setPreset: (preset: ThemePreset) => void;
  readonly setDensity: (density: ThemeDensity) => void;
  readonly resetPreferences: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const THEME_INIT_SCRIPT = `
(function(){
  try {
    var key = '${THEME_STORAGE_KEY}';
    var modes = { dark: 1, light: 1, system: 1 };
    var presets = { 'cilqe-emerald': 1, 'studio-graphite': 1, 'cobalt-ops': 1, 'atelier-stone': 1 };
    var densities = { compact: 1, comfortable: 1, sharp: 1 };
    var raw = window.localStorage.getItem(key);
    var parsed = raw ? JSON.parse(raw) : {};
    var mode = modes[parsed.mode] ? parsed.mode : 'dark';
    var preset = presets[parsed.preset] ? parsed.preset : 'cilqe-emerald';
    var density = densities[parsed.density] ? parsed.density : 'compact';
    var isDark = mode === 'dark' || (mode === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var root = document.documentElement;
    root.classList.toggle('dark', !!isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
    root.setAttribute('data-theme', preset);
    root.setAttribute('data-density', density);
  } catch (_) {}
})();
`;

export function ThemeProvider({ children }: { readonly children: ReactNode }) {
  const [preferences, setPreferences] = useState<ThemePreferences>(DEFAULT_THEME_PREFERENCES);
  const [resolvedMode, setResolvedMode] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    let initial = DEFAULT_THEME_PREFERENCES;
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored) {
        initial = sanitizePreferences(JSON.parse(stored));
      }
    } catch {
      initial = DEFAULT_THEME_PREFERENCES;
    }
    setPreferences(initial);
    setResolvedMode(applyPreferencesToDom(initial));
  }, []);

  useEffect(() => {
    if (preferences.mode !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      setResolvedMode(applyPreferencesToDom(preferences));
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [preferences]);

  const update = useCallback((updater: (prev: ThemePreferences) => ThemePreferences) => {
    setPreferences((prev) => {
      const next = updater(prev);
      setResolvedMode(applyPreferencesToDom(next));
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota or private-mode errors
      }
      return next;
    });
  }, []);

  const setMode = useCallback(
    (mode: ThemeMode) => update((prev) => ({ ...prev, mode })),
    [update],
  );
  const setPreset = useCallback(
    (preset: ThemePreset) => update((prev) => ({ ...prev, preset })),
    [update],
  );
  const setDensity = useCallback(
    (density: ThemeDensity) => update((prev) => ({ ...prev, density })),
    [update],
  );
  const resetPreferences = useCallback(
    () => update(() => DEFAULT_THEME_PREFERENCES),
    [update],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      preferences,
      resolvedMode,
      setMode,
      setPreset,
      setDensity,
      resetPreferences,
    }),
    [preferences, resolvedMode, setMode, setPreset, setDensity, resetPreferences],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider.');
  }
  return ctx;
}

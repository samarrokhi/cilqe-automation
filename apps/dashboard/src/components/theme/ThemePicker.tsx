'use client';

import { Check, Monitor, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import {
  THEME_DENSITIES,
  THEME_MODES,
  THEME_PRESETS,
  useTheme,
  type ThemeMode,
} from '@/components/theme/ThemeProvider';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

function ModeIcon({ mode }: { readonly mode: ThemeMode }) {
  if (mode === 'light') return <Sun className="size-3.5" />;
  if (mode === 'system') return <Monitor className="size-3.5" />;
  return <Moon className="size-3.5" />;
}

export function ThemePicker() {
  const { preferences, setMode, setPreset, setDensity, resetPreferences } = useTheme();

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="theme-picker-trigger"
          aria-label="Customize theme"
          className="gap-1.5"
        >
          <Palette className="size-3.5 text-primary" />
          <span className="hidden sm:inline">Theme</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 p-3.5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-foreground">Appearance &amp; Theme</p>
            <p className="text-[11px] text-muted-foreground">
              Saved locally. Mockup viewports stay neutral gray.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Reset theme defaults"
            title="Reset defaults"
            onClick={resetPreferences}
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>

        <Separator />

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Mode</p>
          <div className="grid grid-cols-3 gap-1 rounded-md border border-border bg-muted/50 p-1">
            {THEME_MODES.map((m) => {
              const active = preferences.mode === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  data-testid={`theme-mode-${m.value}`}
                  aria-pressed={active}
                  onClick={() => setMode(m.value)}
                  className={cn(
                    'flex min-h-7 items-center justify-center gap-1 rounded-sm px-2 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <ModeIcon mode={m.value} />
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Preset</p>
          <div className="grid grid-cols-1 gap-1.5">
            {THEME_PRESETS.map((preset) => {
              const active = preferences.preset === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  data-testid={`theme-preset-${preset.value}`}
                  aria-pressed={active}
                  onClick={() => setPreset(preset.value)}
                  className={cn(
                    'flex min-h-9 w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-accent text-accent-foreground'
                      : 'border-border bg-card text-card-foreground hover:bg-accent/50',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex items-center -space-x-1" aria-hidden="true">
                      {preset.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="size-3.5 rounded-full border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                    <div>
                      <p className="text-xs font-medium leading-tight">{preset.label}</p>
                      <p className="text-[10px] text-muted-foreground">{preset.description}</p>
                    </div>
                  </div>
                  {active && <Check className="size-3.5 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Density &amp; Radius</p>
          <div className="grid grid-cols-3 gap-1">
            {THEME_DENSITIES.map((d) => {
              const active = preferences.density === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  data-testid={`theme-density-${d.value}`}
                  aria-pressed={active}
                  onClick={() => setDensity(d.value)}
                  className={cn(
                    'flex min-h-8 flex-col items-center justify-center rounded-md border px-1.5 py-1 text-[10px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-accent font-semibold text-accent-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{d.label.replace('Studio ', '')}</span>
                  <span className="font-mono text-[9px] opacity-80">{d.radiusLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

'use client';

import {
  CheckSquare,
  FilePlus2,
  Home,
  Image as ImageIcon,
  LayoutTemplate,
  Monitor,
  Moon,
  Palette,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  THEME_DENSITIES,
  THEME_PRESETS,
  useTheme,
} from '@/components/theme/ThemeProvider';
import { Button } from '@/components/ui/button';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';

export function OperatorCommandPalette({
  isAdmin = false,
}: {
  readonly isAdmin?: boolean;
}) {
  const router = useRouter();
  const { setMode, setPreset, setDensity, preferences } = useTheme();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function navigate(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="command-palette-trigger"
        onClick={() => setOpen(true)}
        className="gap-2 text-muted-foreground hover:text-foreground"
      >
        <Search className="size-3.5" aria-hidden="true" />
        <span className="hidden md:inline">Jump to...</span>
        <span className="sr-only md:hidden">Jump to command palette</span>
        <kbd
          aria-hidden="true"
          className="hidden rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline"
        >
          ⌘K
        </kbd>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Operator Command Palette"
        description="Jump to dashboard views or switch theme mode, preset, and density."
      >
        <CommandInput placeholder="Type a command or search routes..." />
        <CommandList>
          <CommandEmpty>No matching commands found.</CommandEmpty>

          <CommandGroup heading="Navigation">
            <CommandItem onSelect={() => navigate('/')}>
              <Home />
              <span>Overview</span>
              <CommandShortcut>/</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={() => navigate('/product-templates')}>
              <LayoutTemplate />
              <span>Product Templates</span>
            </CommandItem>
            <CommandItem onSelect={() => navigate('/product-templates/new')}>
              <FilePlus2 />
              <span>New Product Template</span>
            </CommandItem>
            <CommandItem onSelect={() => navigate('/studio')}>
              <ImageIcon />
              <span>Artwork Library</span>
            </CommandItem>
            <CommandItem onSelect={() => navigate('/offers')}>
              <ShoppingBag />
              <span>Offers &amp; Bundles</span>
            </CommandItem>
            <CommandItem onSelect={() => navigate('/reviews')}>
              <CheckSquare />
              <span>Reviews</span>
              <CommandShortcut>HITL</CommandShortcut>
            </CommandItem>
            <CommandItem onSelect={() => navigate('/reviews/new')}>
              <Sparkles />
              <span>New Product Draft</span>
            </CommandItem>
            {isAdmin && (
              <CommandItem onSelect={() => navigate('/admin/users')}>
                <Users />
                <span>Admin Users</span>
              </CommandItem>
            )}
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup heading="Appearance Mode">
            <CommandItem
              onSelect={() => {
                setMode('dark');
                setOpen(false);
              }}
            >
              <Moon />
              <span>Theme Mode: Dark</span>
              {preferences.mode === 'dark' && <CommandShortcut>Active</CommandShortcut>}
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setMode('light');
                setOpen(false);
              }}
            >
              <Sun />
              <span>Theme Mode: Light</span>
              {preferences.mode === 'light' && <CommandShortcut>Active</CommandShortcut>}
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setMode('system');
                setOpen(false);
              }}
            >
              <Monitor />
              <span>Theme Mode: System</span>
              {preferences.mode === 'system' && <CommandShortcut>Active</CommandShortcut>}
            </CommandItem>
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup heading="Theme Presets">
            {THEME_PRESETS.map((preset) => (
              <CommandItem
                key={preset.value}
                onSelect={() => {
                  setPreset(preset.value);
                  setOpen(false);
                }}
              >
                <Palette />
                <span>Preset: {preset.label}</span>
                {preferences.preset === preset.value && (
                  <CommandShortcut>Active</CommandShortcut>
                )}
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup heading="Density & Radius">
            {THEME_DENSITIES.map((d) => (
              <CommandItem
                key={d.value}
                onSelect={() => {
                  setDensity(d.value);
                  setOpen(false);
                }}
              >
                <LayoutTemplate />
                <span>
                  Density: {d.label} ({d.radiusLabel})
                </span>
                {preferences.density === d.value && <CommandShortcut>Active</CommandShortcut>}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}

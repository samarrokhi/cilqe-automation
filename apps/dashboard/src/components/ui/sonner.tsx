'use client';

import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useTheme } from '@/components/theme/ThemeProvider';

function Toaster(props: ToasterProps) {
  const { resolvedMode } = useTheme();
  return (
    <Sonner
      theme={resolvedMode}
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'border border-border bg-popover text-popover-foreground shadow-lg text-xs',
          description: 'text-muted-foreground text-[11px]',
        },
      }}
      {...props}
    />
  );
}

export { Toaster };

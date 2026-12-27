'use client';

import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface ImageZoomProps {
  readonly src: string;
  readonly alt: string;
  readonly title?: string;
  readonly canvasBackdrop?: 'dark' | 'light';
  readonly className?: string;
  readonly children?: ReactNode;
}

/**
 * Kibo-style click-to-zoom studio viewer keeping mockups on calibrated
 * neutral mid-gray (#374151 / #E5E7EB) regardless of active UI theme.
 */
export function ImageZoom({
  src,
  alt,
  title,
  canvasBackdrop = 'dark',
  className,
  children,
}: ImageZoomProps) {
  const [scale, setScale] = useState(1);

  return (
    <Dialog onOpenChange={(open) => !open && setScale(1)}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Zoom ${alt}`}
          className={cn(
            'group relative flex w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-md border border-border outline-none focus-visible:ring-2 focus-visible:ring-ring',
            className,
          )}
        >
          {children ?? (
            <img src={src} alt={alt} className="max-h-full max-w-full object-contain" />
          )}
          <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-100 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            <ZoomIn className="size-3" />
            Zoom
          </span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl gap-3 p-4">
        <DialogHeader className="flex flex-row items-center justify-between gap-3 pr-8">
          <div>
            <DialogTitle>{title ?? alt}</DialogTitle>
            <DialogDescription>
              Calibrated neutral mid-gray viewport ({canvasBackdrop === 'dark' ? '#374151' : '#E5E7EB'})
            </DialogDescription>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Zoom out"
              onClick={() => setScale((s) => Math.max(1, Number((s - 0.5).toFixed(1))))}
              disabled={scale <= 1}
            >
              <ZoomOut />
            </Button>
            <span className="min-w-11 text-center font-mono text-xs text-muted-foreground">
              {Math.round(scale * 100)}%
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Zoom in"
              onClick={() => setScale((s) => Math.min(3, Number((s + 0.5).toFixed(1))))}
              disabled={scale >= 3}
            >
              <ZoomIn />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Reset zoom"
              onClick={() => setScale(1)}
              disabled={scale === 1}
            >
              <RotateCcw />
            </Button>
          </div>
        </DialogHeader>
        <div
          data-canvas={canvasBackdrop}
          className="cilqe-mockup-canvas cilqe-scroll flex max-h-[72vh] min-h-80 items-center justify-center overflow-auto rounded-md border border-border p-4"
        >
          <img
            src={src}
            alt={alt}
            style={{ transform: `scale(${scale})`, transformOrigin: 'center center' }}
            className="max-h-[64vh] w-auto object-contain transition-transform duration-150"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export interface ImageComparisonProps {
  readonly beforeSrc: string;
  readonly afterSrc: string;
  readonly beforeLabel: string;
  readonly afterLabel: string;
  readonly canvasBackdrop?: 'dark' | 'light';
  readonly className?: string;
}

/**
 * Kibo-style Before/After comparison slider with BOTH pointer drag and
 * keyboard-operable range input + numeric readout (WCAG 2.5.7 compliant).
 */
export function ImageComparison({
  beforeSrc,
  afterSrc,
  beforeLabel,
  afterLabel,
  canvasBackdrop = 'dark',
  className,
}: ImageComparisonProps) {
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  function updateFromClientX(clientX: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.round(Math.min(100, Math.max(0, pct))));
  }

  return (
    <div className={cn('space-y-2.5', className)}>
      <div
        ref={containerRef}
        data-canvas={canvasBackdrop}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className="cilqe-mockup-canvas relative flex aspect-square max-h-[460px] w-full cursor-ew-resize touch-none items-center justify-center overflow-hidden rounded-md border border-border select-none"
      >
        <img
          src={afterSrc}
          alt={afterLabel}
          draggable={false}
          className="pointer-events-none h-full w-full object-contain p-3"
        />
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          <img
            src={beforeSrc}
            alt={beforeLabel}
            draggable={false}
            className="h-full w-full object-contain p-3"
          />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(0,0,0,0.65)]"
          style={{ left: `${position}%` }}
        >
          <div className="absolute top-1/2 left-1/2 flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-slate-300 bg-slate-900/90 text-white shadow-md">
            <ArrowLeftRight className="size-3.5" />
          </div>
        </div>

        <span className="pointer-events-none absolute top-2 left-2 rounded bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-slate-100">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute top-2 right-2 rounded bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-slate-100">
          {afterLabel}
        </span>
      </div>

      {/* WCAG 2.5.7 single-pointer / keyboard numeric alternative */}
      <div className="flex items-center gap-3 rounded-md border border-border bg-muted/40 px-3 py-2">
        <Label htmlFor="comparison-split-range" className="shrink-0 text-[11px] text-muted-foreground">
          Split Position
        </Label>
        <input
          id="comparison-split-range"
          data-testid="image-comparison-range"
          type="range"
          min={0}
          max={100}
          step={1}
          value={position}
          onChange={(e) => setPosition(Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-primary"
        />
        <span
          data-testid="image-comparison-readout"
          className="min-w-10 text-right font-mono text-[11px] font-medium text-foreground"
        >
          {position}%
        </span>
      </div>
    </div>
  );
}

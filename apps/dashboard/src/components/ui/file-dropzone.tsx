'use client';

import { AlertTriangle, CheckCircle2, Upload } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface ClientPreflightSpec {
  readonly widthInches: number;
  readonly heightInches: number;
  readonly minDpi: number;
  readonly requireAlpha?: boolean;
}

export interface ClientPreflightResult {
  readonly filename: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly effectiveDpi: number;
  readonly hasAlpha: boolean | null;
  readonly pass: boolean;
  readonly summary: string;
}

export interface FileDropzoneProps {
  readonly inputTestId: string;
  readonly label: string;
  readonly busyLabel?: string;
  readonly hint?: string;
  readonly accept: string;
  readonly multiple?: boolean;
  readonly disabled?: boolean;
  readonly preflightSpec?: ClientPreflightSpec;
  readonly onFilesSelected: (files: FileList) => void;
  readonly className?: string;
}

async function runImagePreflight(
  file: File,
  spec: ClientPreflightSpec,
): Promise<ClientPreflightResult | null> {
  if (!file.type.startsWith('image/')) return null;

  try {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode image'));
        el.src = url;
      });
      const widthPx = img.naturalWidth;
      const heightPx = img.naturalHeight;
      const wIn = Math.max(0.1, spec.widthInches);
      const hIn = Math.max(0.1, spec.heightInches);
      const effectiveDpi = Math.floor(Math.min(widthPx / wIn, heightPx / hIn));

      let hasAlpha: boolean | null = null;
      if (spec.requireAlpha) {
        const sampleSize = 64;
        const canvas = document.createElement('canvas');
        canvas.width = sampleSize;
        canvas.height = sampleSize;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
          const pixels = ctx.getImageData(0, 0, sampleSize, sampleSize).data;
          hasAlpha = false;
          for (let i = 3; i < pixels.length; i += 4) {
            if ((pixels[i] ?? 255) < 250) {
              hasAlpha = true;
              break;
            }
          }
        }
      }

      const dpiOk = effectiveDpi >= spec.minDpi;
      const alphaOk = !spec.requireAlpha || hasAlpha !== false;
      const pass = dpiOk && alphaOk;
      const parts: string[] = [`${effectiveDpi} DPI`, `${widthPx}×${heightPx} px`];
      if (spec.requireAlpha && hasAlpha !== null) {
        parts.push(hasAlpha ? 'Alpha OK' : 'Opaque BG');
      }

      return {
        filename: file.name,
        widthPx,
        heightPx,
        effectiveDpi,
        hasAlpha,
        pass,
        summary: dpiOk
          ? `Pre-Flight Pass: ${spec.minDpi}+ DPI (${parts.join(' · ')})`
          : `Pre-Flight Warning: ~${effectiveDpi} DPI (< ${spec.minDpi} DPI target · ${widthPx}×${heightPx} px)`,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

/**
 * Kibo/Dice-style accessible file dropzone with optional instant client-side
 * DPI & alpha transparency pre-flight check (INV-PRINT-01 / INV-PRINT-02).
 */
export function FileDropzone({
  inputTestId,
  label,
  busyLabel,
  hint,
  accept,
  multiple = false,
  disabled = false,
  preflightSpec,
  onFilesSelected,
  className,
}: FileDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const [preflight, setPreflight] = useState<ClientPreflightResult | null>(null);

  function handleIncoming(files: FileList | null) {
    if (!files || files.length === 0) return;
    if (preflightSpec && files[0]) {
      void runImagePreflight(files[0], preflightSpec).then((res) => {
        if (res) setPreflight(res);
      });
    }
    onFilesSelected(files);
  }

  function handleDragOver(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    if (!disabled) setDragging(true);
  }

  function handleDragLeave(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
  }

  function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    handleIncoming(e.dataTransfer.files);
  }

  return (
    <div className={cn('space-y-2', className)}>
      <label
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-3 py-3 text-center transition-colors focus-within:ring-2 focus-within:ring-ring',
          disabled
            ? 'cursor-not-allowed border-border bg-muted/30 opacity-60'
            : dragging
              ? 'border-primary bg-accent/60 text-foreground'
              : 'border-border bg-muted/30 text-foreground hover:border-primary/70 hover:bg-accent/25',
        )}
      >
        <Upload className="size-4 text-primary" aria-hidden="true" />
        <span className="text-xs font-semibold">
          {disabled && busyLabel ? busyLabel : label}
        </span>
        {hint ? <span className="text-[10px] text-muted-foreground">{hint}</span> : null}
        <input
          type="file"
          data-testid={inputTestId}
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(e) => {
            handleIncoming(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
        />
      </label>

      {preflight ? (
        <div
          data-testid="client-dpi-preflight-badge"
          role="status"
          className="flex flex-wrap items-center gap-1.5"
        >
          <Badge variant={preflight.pass ? 'success' : 'warning'} className="whitespace-normal">
            {preflight.pass ? (
              <CheckCircle2 aria-hidden="true" />
            ) : (
              <AlertTriangle aria-hidden="true" />
            )}
            <span>{preflight.summary}</span>
          </Badge>
        </div>
      ) : null}
    </div>
  );
}

'use client';

import type {
  BlankCategory,
  NormalizedPrintRegionDto,
  PrintAnchorMode,
  PrintExclusionZoneDto,
  PrintExclusionZoneKind,
  PrintPlacement,
  PrintZoneVisualCalibrationDto,
  ProductReferencePhotoDto,
} from '@cilqe/generated-types';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { validatePrintZoneVisualCalibrationClient } from '@/lib/print-spec-policy-client';

export interface VisualPrintZoneCalibratorProps {
  readonly photos: readonly ProductReferencePhotoDto[];
  readonly category: BlankCategory;
  readonly placement: PrintPlacement;
  readonly widthInches: number;
  readonly heightInches: number;
  readonly value: PrintZoneVisualCalibrationDto | null | undefined;
  readonly onChange: (next: PrintZoneVisualCalibrationDto | null) => void;
}

const ANCHOR_OPTIONS: ReadonlyArray<{ value: PrintAnchorMode; label: string }> = [
  { value: 'TOP_CENTER', label: 'Top Center (collar / shoulder drop)' },
  { value: 'CENTER', label: 'Center (balanced)' },
  { value: 'BOTTOM_CENTER', label: 'Bottom Center' },
  { value: 'FULL_WRAP', label: 'Full Wrap (drinkware / wide)' },
];

const EXCLUSION_KIND_OPTIONS: ReadonlyArray<{ value: PrintExclusionZoneKind; label: string }> = [
  { value: 'COLLAR', label: 'Collar / Neckline' },
  { value: 'POCKET', label: 'Kangaroo / Chest Pocket' },
  { value: 'SEAM', label: 'Seam / Zipper' },
  { value: 'HANDLE', label: 'Mug Handle' },
  { value: 'CAMERA_CUTOUT', label: 'Camera Cutout' },
  { value: 'RIM', label: 'Top / Bottom Rim' },
  { value: 'CUSTOM', label: 'Custom Exclusion' },
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round3 = (value: number) => Math.round(value * 1000) / 1000;

export function buildDefaultVisualCalibration(
  referencePhotoId: string,
  category: BlankCategory,
  placement: PrintPlacement,
): PrintZoneVisualCalibrationDto {
  let region: NormalizedPrintRegionDto;

  if (placement.startsWith('sleeve') || placement.startsWith('neck')) {
    region = {
      xNorm: 0.35,
      yNorm: 0.32,
      widthNorm: 0.3,
      heightNorm: 0.3,
      rotationDeg: 0,
      anchorMode: 'CENTER',
    };
  } else if (placement === 'back') {
    region = {
      xNorm: 0.28,
      yNorm: 0.22,
      widthNorm: 0.44,
      heightNorm: 0.46,
      rotationDeg: 0,
      anchorMode: 'TOP_CENTER',
    };
  } else if (category === 't-shirt' || category === 'hoodie') {
    region = {
      xNorm: 0.28,
      yNorm: 0.24,
      widthNorm: 0.44,
      heightNorm: 0.44,
      rotationDeg: 0,
      anchorMode: 'TOP_CENTER',
    };
  } else if (category === 'mug') {
    region = {
      xNorm: 0.22,
      yNorm: 0.26,
      widthNorm: 0.56,
      heightNorm: 0.48,
      rotationDeg: 0,
      anchorMode: 'FULL_WRAP',
    };
  } else {
    region = {
      xNorm: 0.22,
      yNorm: 0.2,
      widthNorm: 0.56,
      heightNorm: 0.6,
      rotationDeg: 0,
      anchorMode: 'CENTER',
    };
  }

  return {
    referencePhotoId,
    region,
    exclusionZones: [],
    updatedAt: new Date().toISOString(),
  };
}

function clampRegion(region: NormalizedPrintRegionDto): NormalizedPrintRegionDto {
  const widthNorm = round3(clamp(Number.isFinite(region.widthNorm) ? region.widthNorm : 0.4, 0.05, 1));
  const heightNorm = round3(clamp(Number.isFinite(region.heightNorm) ? region.heightNorm : 0.4, 0.05, 1));
  const xNorm = round3(clamp(Number.isFinite(region.xNorm) ? region.xNorm : 0.25, 0, Math.max(0, 1 - widthNorm)));
  const yNorm = round3(clamp(Number.isFinite(region.yNorm) ? region.yNorm : 0.25, 0, Math.max(0, 1 - heightNorm)));
  const rotationDeg =
    region.rotationDeg !== undefined && Number.isFinite(region.rotationDeg)
      ? Math.round(clamp(region.rotationDeg, -45, 45) * 10) / 10
      : 0;
  return {
    xNorm,
    yNorm,
    widthNorm,
    heightNorm,
    rotationDeg,
    anchorMode: region.anchorMode,
  };
}

function clampExclusionZone(zone: PrintExclusionZoneDto): PrintExclusionZoneDto {
  const widthNorm = round3(clamp(Number.isFinite(zone.widthNorm) ? zone.widthNorm : 0.25, 0.04, 1));
  const heightNorm = round3(clamp(Number.isFinite(zone.heightNorm) ? zone.heightNorm : 0.12, 0.04, 1));
  const xNorm = round3(clamp(Number.isFinite(zone.xNorm) ? zone.xNorm : 0.35, 0, Math.max(0, 1 - widthNorm)));
  const yNorm = round3(clamp(Number.isFinite(zone.yNorm) ? zone.yNorm : 0.1, 0, Math.max(0, 1 - heightNorm)));
  return {
    kind: zone.kind,
    ...(zone.label !== undefined ? { label: zone.label } : {}),
    xNorm,
    yNorm,
    widthNorm,
    heightNorm,
  };
}

function toExclusionTuple(
  zones: readonly PrintExclusionZoneDto[],
): NonNullable<PrintZoneVisualCalibrationDto['exclusionZones']> {
  return zones
    .slice(0, 8)
    .map(clampExclusionZone) as NonNullable<PrintZoneVisualCalibrationDto['exclusionZones']>;
}

export function VisualPrintZoneCalibrator({
  photos,
  category,
  placement,
  widthInches,
  heightInches,
  value,
  onChange,
}: VisualPrintZoneCalibratorProps) {
  const fallbackPhoto = photos[0];
  const activePhoto =
    photos.find((p) => p.id === value?.referencePhotoId) ?? fallbackPhoto ?? null;

  const activeCal: PrintZoneVisualCalibrationDto | null = activePhoto
    ? value && value.referencePhotoId
      ? {
          ...value,
          referencePhotoId: activePhoto.id,
          region: clampRegion(value.region),
          exclusionZones: toExclusionTuple(value.exclusionZones ?? []),
        }
      : buildDefaultVisualCalibration(activePhoto.id, category, placement)
    : null;

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<{
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    startRegion: NormalizedPrintRegionDto;
  } | null>(null);

  const [newExclKind, setNewExclKind] = useState<PrintExclusionZoneKind>(
    category === 'mug'
      ? 'HANDLE'
      : category === 'phone-case'
        ? 'CAMERA_CUTOUT'
        : category === 'hoodie'
          ? 'POCKET'
          : 'COLLAR',
  );
  const [newExclLabel, setNewExclLabel] = useState('');
  const [canvasBackdrop, setCanvasBackdrop] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    if (!dragState || !activeCal) return;

    function handlePointerMove(e: PointerEvent) {
      const container = canvasRef.current;
      if (!container || !dragState || !activeCal) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dxNorm = (e.clientX - dragState.startClientX) / rect.width;
      const dyNorm = (e.clientY - dragState.startClientY) / rect.height;

      const nextRegion =
        dragState.mode === 'move'
          ? clampRegion({
              ...dragState.startRegion,
              xNorm: dragState.startRegion.xNorm + dxNorm,
              yNorm: dragState.startRegion.yNorm + dyNorm,
            })
          : clampRegion({
              ...dragState.startRegion,
              widthNorm: clamp(
                dragState.startRegion.widthNorm + dxNorm,
                0.05,
                1 - dragState.startRegion.xNorm,
              ),
              heightNorm: clamp(
                dragState.startRegion.heightNorm + dyNorm,
                0.05,
                1 - dragState.startRegion.yNorm,
              ),
            });

      const candidate: PrintZoneVisualCalibrationDto = {
        ...activeCal,
        region: nextRegion,
        updatedAt: new Date().toISOString(),
      };
      if (validatePrintZoneVisualCalibrationClient(candidate).ok) {
        onChange(candidate);
      }
    }

    function handlePointerUp() {
      setDragState(null);
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState, activeCal, onChange]);

  if (!activePhoto || !activeCal) {
    return (
      <div className="rounded-lg border border-border bg-muted/40 p-4 text-xs text-muted-foreground">
        Upload at least 1 reference photo in Section 1 to mark the print area visually.
      </div>
    );
  }

  function emitCalibration(
    next: Omit<PrintZoneVisualCalibrationDto, 'exclusionZones'> & {
      readonly exclusionZones?: readonly PrintExclusionZoneDto[];
    },
  ) {
    const normalized: PrintZoneVisualCalibrationDto = {
      referencePhotoId: next.referencePhotoId,
      region: clampRegion(next.region),
      exclusionZones: toExclusionTuple(next.exclusionZones ?? []),
      updatedAt: new Date().toISOString(),
    };
    if (validatePrintZoneVisualCalibrationClient(normalized).ok) {
      onChange(normalized);
    }
  }

  function startDrag(mode: 'move' | 'resize', e: ReactPointerEvent) {
    if (!activeCal) return;
    e.preventDefault();
    e.stopPropagation();
    setDragState({
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRegion: activeCal.region,
    });
  }

  const { region } = activeCal;
  const exclusionZones = activeCal.exclusionZones ?? [];

  const anchorTopPct =
    region.anchorMode === 'TOP_CENTER'
      ? '12%'
      : region.anchorMode === 'BOTTOM_CENTER'
        ? '88%'
        : '50%';

  return (
    <div
      data-testid="visual-print-zone-calibrator"
      className="grid gap-4 rounded-xl border border-primary/45 bg-card p-3.5 lg:grid-cols-12"
    >
      {/* Interactive Photo Overlay Canvas */}
      <div className="space-y-2 lg:col-span-12">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">
            Drag cyan box or corner handle ({Math.round(region.widthNorm * 100)}% &times;{' '}
            {Math.round(region.heightNorm * 100)}%)
          </span>
          <div className="flex items-center gap-1" role="group" aria-label="Calibrator canvas backdrop">
            <button
              type="button"
              aria-pressed={canvasBackdrop === 'dark'}
              onClick={() => setCanvasBackdrop('dark')}
              className={`min-h-7 rounded border px-2 py-0.5 text-[10px] font-medium transition ${
                canvasBackdrop === 'dark'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              Dark Neutral
            </button>
            <button
              type="button"
              aria-pressed={canvasBackdrop === 'light'}
              onClick={() => setCanvasBackdrop('light')}
              className={`min-h-7 rounded border px-2 py-0.5 text-[10px] font-medium transition ${
                canvasBackdrop === 'light'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              Light Neutral
            </button>
          </div>
        </div>

        <div
          ref={canvasRef}
          data-testid="calibrator-canvas-stage"
          data-canvas={canvasBackdrop}
          className="cilqe-mockup-canvas relative aspect-square w-full select-none overflow-hidden rounded-lg border border-border"
        >
          <img
            src={`/api/creative/reference-photos/${encodeURIComponent(activePhoto.id)}/image`}
            alt={activePhoto.label}
            draggable={false}
            className="h-full w-full object-contain"
          />

          {/* Amber Exclusion Zones */}
          {exclusionZones.map((ez, idx) => (
            <div
              key={`${ez.kind}-${idx}`}
              data-testid="visual-calibration-exclusion-box"
              style={{
                left: `${ez.xNorm * 100}%`,
                top: `${ez.yNorm * 100}%`,
                width: `${ez.widthNorm * 100}%`,
                height: `${ez.heightNorm * 100}%`,
              }}
              className="pointer-events-none absolute rounded border-2 border-dashed border-amber-400 bg-amber-500/20"
            >
              <span className="inline-block rounded-br bg-amber-950 px-1.5 py-0.5 text-[9px] font-bold text-amber-100">
                NO-PRINT: {ez.label?.trim() || ez.kind}
              </span>
            </div>
          ))}

          {/* Cyan Draggable Printable Box */}
          <div
            data-testid="visual-calibration-print-box"
            onPointerDown={(e) => startDrag('move', e)}
            style={{
              left: `${region.xNorm * 100}%`,
              top: `${region.yNorm * 100}%`,
              width: `${region.widthNorm * 100}%`,
              height: `${region.heightNorm * 100}%`,
              transform: region.rotationDeg ? `rotate(${region.rotationDeg}deg)` : undefined,
            }}
            className="absolute cursor-move rounded border-2 border-dashed border-cyan-400 bg-cyan-500/15 shadow-[0_0_0_1px_rgba(8,51,68,0.65)]"
          >
            <span className="pointer-events-none inline-block rounded-br bg-cyan-950 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-100">
              PRINT {widthInches}&times;{heightInches}&Prime;
            </span>

            {/* Anchor Crosshair Dot */}
            <span
              style={{ left: '50%', top: anchorTopPct }}
              className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cyan-200 bg-cyan-500 shadow"
            />

            {/* Bottom-right resize handle (24x24px hitbox WCAG 2.5.8) */}
            <button
              type="button"
              aria-label="Resize printable region"
              data-testid="visual-calibration-resize-handle"
              onPointerDown={(e) => startDrag('resize', e)}
              className="absolute -bottom-3 -right-3 size-6 cursor-nwse-resize rounded-sm border border-cyan-950 bg-cyan-300 shadow hover:bg-cyan-200 focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
      </div>

      {/* Controls & Exclusion Zones */}
      <div className="space-y-3 text-xs lg:col-span-12">
        {photos.length > 1 ? (
          <label className="block text-foreground">
            Calibration Photo
            <select
              data-testid="visual-cal-photo-select"
              value={activePhoto.id}
              onChange={(e) =>
                emitCalibration({
                  ...activeCal,
                  referencePhotoId: e.target.value,
                })
              }
              className="mt-1 min-h-7 w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
            >
              {photos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="block text-foreground">
          Anchor Alignment
          <select
            data-testid="visual-cal-anchor-select"
            value={region.anchorMode}
            onChange={(e) =>
              emitCalibration({
                ...activeCal,
                region: {
                  ...region,
                  anchorMode: e.target.value as PrintAnchorMode,
                },
              })
            }
            className="mt-1 min-h-7 w-full rounded border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
          >
            {ANCHOR_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-5 gap-2">
          <label className="text-[11px] text-muted-foreground">
            X (%)
            <input
              type="number"
              data-testid="visual-cal-x"
              min={0}
              max={95}
              step={1}
              value={Math.round(region.xNorm * 100)}
              onChange={(e) =>
                emitCalibration({
                  ...activeCal,
                  region: { ...region, xNorm: (Number(e.target.value) || 0) / 100 },
                })
              }
              className="mt-1 min-h-7 w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
            />
          </label>
          <label className="text-[11px] text-muted-foreground">
            Y (%)
            <input
              type="number"
              data-testid="visual-cal-y"
              min={0}
              max={95}
              step={1}
              value={Math.round(region.yNorm * 100)}
              onChange={(e) =>
                emitCalibration({
                  ...activeCal,
                  region: { ...region, yNorm: (Number(e.target.value) || 0) / 100 },
                })
              }
              className="mt-1 min-h-7 w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
            />
          </label>
          <label className="text-[11px] text-muted-foreground">
            W (%)
            <input
              type="number"
              data-testid="visual-cal-w"
              min={5}
              max={100}
              step={1}
              value={Math.round(region.widthNorm * 100)}
              onChange={(e) =>
                emitCalibration({
                  ...activeCal,
                  region: { ...region, widthNorm: (Number(e.target.value) || 5) / 100 },
                })
              }
              className="mt-1 min-h-7 w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
            />
          </label>
          <label className="text-[11px] text-muted-foreground">
            H (%)
            <input
              type="number"
              data-testid="visual-cal-h"
              min={5}
              max={100}
              step={1}
              value={Math.round(region.heightNorm * 100)}
              onChange={(e) =>
                emitCalibration({
                  ...activeCal,
                  region: { ...region, heightNorm: (Number(e.target.value) || 5) / 100 },
                })
              }
              className="mt-1 min-h-7 w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
            />
          </label>
          <label className="text-[11px] text-muted-foreground">
            Rot (&deg;)
            <input
              type="number"
              data-testid="visual-cal-rot"
              min={-45}
              max={45}
              step={1}
              value={region.rotationDeg ?? 0}
              onChange={(e) =>
                emitCalibration({
                  ...activeCal,
                  region: { ...region, rotationDeg: Number(e.target.value) || 0 },
                })
              }
              className="mt-1 min-h-7 w-full rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
            />
          </label>
        </div>

        {/* Exclusion Zones */}
        <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-950 dark:text-amber-200">
              No-Print Exclusion Zones ({exclusionZones.length}/8)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              data-testid="visual-cal-exclusion-kind"
              aria-label="Exclusion zone kind"
              value={newExclKind}
              onChange={(e) => setNewExclKind(e.target.value as PrintExclusionZoneKind)}
              className="min-h-7 rounded border border-input bg-background px-2 py-1 text-[11px] text-foreground"
            >
              {EXCLUSION_KIND_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newExclLabel}
              onChange={(e) => setNewExclLabel(e.target.value)}
              placeholder="Optional label"
              maxLength={80}
              className="min-h-7 min-w-[120px] flex-1 rounded border border-input bg-background px-2 py-1 text-[11px] text-foreground"
            />
            <button
              type="button"
              data-testid="add-exclusion-zone-btn"
              disabled={exclusionZones.length >= 8}
              onClick={() => {
                const defaultBox: PrintExclusionZoneDto =
                  newExclKind === 'POCKET'
                    ? { kind: 'POCKET', xNorm: 0.28, yNorm: 0.72, widthNorm: 0.44, heightNorm: 0.18 }
                    : newExclKind === 'HANDLE'
                      ? { kind: 'HANDLE', xNorm: 0.76, yNorm: 0.25, widthNorm: 0.18, heightNorm: 0.5 }
                      : newExclKind === 'CAMERA_CUTOUT'
                        ? { kind: 'CAMERA_CUTOUT', xNorm: 0.22, yNorm: 0.08, widthNorm: 0.22, heightNorm: 0.18 }
                        : { kind: newExclKind, xNorm: 0.32, yNorm: 0.06, widthNorm: 0.36, heightNorm: 0.12 };
                emitCalibration({
                  ...activeCal,
                  exclusionZones: [
                    ...exclusionZones,
                    {
                      ...defaultBox,
                      ...(newExclLabel.trim() ? { label: newExclLabel.trim() } : {}),
                    },
                  ],
                });
                setNewExclLabel('');
              }}
              className="min-h-7 rounded border border-amber-600/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-500/25 disabled:opacity-40 dark:text-amber-200"
            >
              + Add Exclusion Zone
            </button>
          </div>

          {exclusionZones.length > 0 ? (
            <div className="space-y-1.5">
              {exclusionZones.map((ez, idx) => (
                <div
                  key={`${ez.kind}-${idx}`}
                  className="flex flex-wrap items-center gap-1.5 rounded border border-border bg-background px-2 py-1 text-[10px]"
                >
                  <span className="min-w-[85px] font-semibold text-amber-950 dark:text-amber-200">
                    {ez.label?.trim() || ez.kind}
                  </span>
                  {(['xNorm', 'yNorm', 'widthNorm', 'heightNorm'] as const).map((field) => (
                    <label key={field} className="inline-flex items-center gap-1 text-muted-foreground">
                      <span>{field[0]?.toUpperCase()}</span>
                      <input
                        type="number"
                        min={field.startsWith('w') || field.startsWith('h') ? 4 : 0}
                        max={100}
                        value={Math.round(ez[field] * 100)}
                        onChange={(e) => {
                          const nextZones = exclusionZones.map((item, i) =>
                            i === idx
                              ? { ...item, [field]: (Number(e.target.value) || 0) / 100 }
                              : item,
                          );
                          emitCalibration({ ...activeCal, exclusionZones: nextZones });
                        }}
                        className="min-h-7 w-12 rounded border border-input bg-background px-1 py-0.5 text-[10px] text-foreground"
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      emitCalibration({
                        ...activeCal,
                        exclusionZones: exclusionZones.filter((_, i) => i !== idx),
                      })
                    }
                    className="ml-auto inline-flex min-h-7 items-center px-1.5 text-destructive hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            data-testid="reset-visual-calibration-btn"
            onClick={() =>
              emitCalibration(buildDefaultVisualCalibration(activePhoto.id, category, placement))
            }
            className="min-h-7 rounded border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
          >
            Reset Box
          </button>
          <button
            type="button"
            data-testid="clear-visual-calibration-btn"
            onClick={() => onChange(null)}
            className="min-h-7 rounded border border-destructive/45 bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/20"
          >
            Clear Calibration
          </button>
        </div>
      </div>
    </div>
  );
}

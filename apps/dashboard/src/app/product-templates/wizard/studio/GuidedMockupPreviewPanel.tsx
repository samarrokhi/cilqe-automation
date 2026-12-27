'use client';

import type {
  ArtworkPackageDto,
  BlankCategory,
  GenerateGuidedMockupPreviewResponseDto,
  GuidedOutputQuality,
  MockupScenePreset,
  PrintPlacement,
  ProductReferencePhotoDto,
  ProductTemplatePrintZoneDto,
} from '@cilqe/generated-types';
import { AlertTriangle, Sparkles, ZoomIn } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { placementLabel } from '../wizard-helpers';
import type { StudioColorwayEntry } from './ReferencePhotosAndPatternsPanel';

export interface StudioDisplayZoneEntry {
  readonly placement: PrintPlacement;
  readonly label: string;
  readonly zone: ProductTemplatePrintZoneDto;
  readonly sourceCodes: readonly string[];
  readonly isActiveInTemplate: boolean;
}

export interface StudioGeneratedMockupItem {
  readonly id: string;
  readonly placement: PrintPlacement;
  readonly colorLabel: string;
  readonly colorHex: string | null;
  readonly createdAt: string;
  readonly response: GenerateGuidedMockupPreviewResponseDto;
}

const SCENE_OPTIONS: ReadonlyArray<{ value: '' | MockupScenePreset; label: string }> = [
  { value: '', label: 'Match Reference Photo (exact setting & angle)' },
  { value: 'minimal-studio-model', label: 'Minimal Studio Model' },
  { value: 'cafe-tabletop', label: 'Cafe Tabletop' },
  { value: 'gallery-wall-frame', label: 'Gallery Wall Frame' },
  { value: 'urban-streetwear', label: 'Urban Streetwear' },
];

export interface GuidedMockupPreviewPanelProps {
  readonly category: BlankCategory;
  readonly activeZone: ProductTemplatePrintZoneDto;
  readonly activeIsVerified: boolean;
  readonly activeSafeMarginPx: number;
  readonly artworks: readonly ArtworkPackageDto[];
  readonly selectedArtworkId: string;
  readonly selectedArtwork: ArtworkPackageDto | null;
  readonly uploadingArtwork: boolean;
  readonly allDisplayZones: readonly StudioDisplayZoneEntry[];
  readonly getZonePhotoCount: (zone: ProductTemplatePrintZoneDto) => number;
  readonly selectedMockupPlacements: readonly PrintPlacement[];
  readonly distinctColors: readonly StudioColorwayEntry[];
  readonly selectedColorSlugs: readonly string[];
  readonly familySwatchesBySlug: ReadonlyMap<string, ProductReferencePhotoDto>;
  readonly activeExactBySlug: ReadonlyMap<string, ProductReferencePhotoDto>;
  readonly showSceneOptions: boolean;
  readonly scenePreset: '' | MockupScenePreset;
  readonly outputQuality: GuidedOutputQuality;
  readonly customPrompt: string;
  readonly generatingMockups: boolean;
  readonly generatedMockups: readonly StudioGeneratedMockupItem[];
  readonly onUploadArtwork: (file: File | null) => Promise<void>;
  readonly onChangeArtworkId: (id: string) => void;
  readonly onSelectAllReadySides: () => void;
  readonly onToggleMockupPlacement: (placement: PrintPlacement) => void;
  readonly onSelectAllColors: () => void;
  readonly onToggleColorSlug: (slug: string) => void;
  readonly onToggleSceneOptions: () => void;
  readonly onChangeScenePreset: (preset: '' | MockupScenePreset) => void;
  readonly onChangeOutputQuality: (quality: GuidedOutputQuality) => void;
  readonly onChangeCustomPrompt: (prompt: string) => void;
  readonly onGenerateMockups: () => Promise<void>;
  readonly onOpenLightbox: (index: number) => void;
  readonly onClearMockups: () => void;
  readonly onRemoveMockup: (id: string) => void;
}

export function GuidedMockupPreviewPanel({
  category,
  activeZone,
  activeIsVerified,
  activeSafeMarginPx,
  artworks,
  selectedArtworkId,
  selectedArtwork,
  uploadingArtwork,
  allDisplayZones,
  getZonePhotoCount,
  selectedMockupPlacements,
  distinctColors,
  selectedColorSlugs,
  familySwatchesBySlug,
  activeExactBySlug,
  showSceneOptions,
  scenePreset,
  outputQuality,
  customPrompt,
  generatingMockups,
  generatedMockups,
  onUploadArtwork,
  onChangeArtworkId,
  onSelectAllReadySides,
  onToggleMockupPlacement,
  onSelectAllColors,
  onToggleColorSlug,
  onToggleSceneOptions,
  onChangeScenePreset,
  onChangeOutputQuality,
  onChangeCustomPrompt,
  onGenerateMockups,
  onOpenLightbox,
  onClearMockups,
  onRemoveMockup,
}: GuidedMockupPreviewPanelProps) {
  const requireAlpha = category !== 'mug' && category !== 'poster';

  return (
    <Card data-testid="guided-mockup-studio" className="h-full border-border bg-card">
      <CardHeader className="gap-1.5 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-sm font-semibold text-foreground">
            3. Preview Mockups
          </CardTitle>
          <Badge variant="secondary">Optional</Badge>
        </div>
        <CardDescription className="text-[11px]">
          Test artwork placement with instant client DPI &amp; alpha pre-flight checks.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <FileDropzone
          inputTestId="inline-artwork-upload-input"
          label="+ Upload New Artwork"
          busyLabel="Uploading Artwork..."
          hint={`Instant pre-flight checks ${activeZone.minDpi}+ DPI at ${activeZone.widthInches}×${activeZone.heightInches}"`}
          accept="image/png,image/jpeg,image/webp"
          disabled={uploadingArtwork}
          preflightSpec={{
            widthInches: activeZone.widthInches,
            heightInches: activeZone.heightInches,
            minDpi: activeZone.minDpi,
            requireAlpha,
          }}
          onFilesSelected={(files) => {
            void onUploadArtwork(files[0] ?? null);
          }}
        />

        <div className="space-y-1">
          <Label htmlFor="studio-test-artwork">Test Artwork</Label>
          <select
            id="studio-test-artwork"
            aria-label="Artwork for Mockup"
            value={selectedArtworkId}
            onChange={(e) => onChangeArtworkId(e.target.value)}
            className="h-[var(--ui-control-h,2rem)] w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {artworks.length === 0 ? (
              <option value="">No artworks yet — upload one above</option>
            ) : null}
            {artworks.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title} ({a.widthPx}&times;{a.heightPx})
              </option>
            ))}
          </select>
        </div>

        {!activeIsVerified &&
        selectedArtwork &&
        (selectedArtwork.hardBorderNearEdgeWarning || selectedArtwork.opaqueBackgroundWarning) ? (
          <div
            data-testid="artwork-preflight-warning-banner"
            className="flex items-start gap-2 rounded-lg border border-warning/50 bg-warning/15 px-3 py-2 text-[11px] text-foreground"
          >
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <strong>Unverified Spec Pre-Flight Advisory:</strong>{' '}
              {selectedArtwork.hardBorderNearEdgeWarning
                ? 'Artwork has solid opaque pixels near the outer 2% border. '
                : ''}
              {selectedArtwork.opaqueBackgroundWarning
                ? 'Artwork lacks substantial transparent margins. '
                : ''}
              Expanded safe margin ({activeSafeMarginPx} px) recommended until verified.
            </div>
          </div>
        ) : null}

        {/* Sides to Preview */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">Sides to Preview</span>
            <button
              type="button"
              onClick={onSelectAllReadySides}
              className="inline-flex min-h-6 items-center text-[11px] font-medium text-primary hover:underline"
            >
              Select All Ready Sides
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5" data-testid="mockup-side-selector">
            {allDisplayZones.map((entry) => {
              const photoCount = getZonePhotoCount(entry.zone);
              const checked = selectedMockupPlacements.includes(entry.placement);
              const disabled = photoCount === 0;
              return (
                <button
                  key={entry.placement}
                  type="button"
                  disabled={disabled}
                  title={disabled ? `Upload a ${entry.label} photo in Section 1 first` : undefined}
                  data-testid={`mockup-side-chip-${entry.placement}`}
                  aria-pressed={checked}
                  onClick={() => onToggleMockupPlacement(entry.placement)}
                  className={cn(
                    'inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    disabled
                      ? 'cursor-not-allowed border-border bg-muted/20 text-muted-foreground opacity-50'
                      : checked
                        ? 'border-primary bg-accent font-medium text-accent-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{entry.label}</span>
                  <span className="text-[10px] opacity-80">
                    ({photoCount > 0 ? `${photoCount}` : '0'})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Multi-Select Product Colorways */}
        {distinctColors.length > 0 ? (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                Colors ({selectedColorSlugs.length} selected)
              </span>
              <button
                type="button"
                onClick={onSelectAllColors}
                className="inline-flex min-h-6 items-center text-[11px] font-medium text-primary hover:underline"
              >
                Select All Colors
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" data-testid="mockup-color-selector">
              <button
                type="button"
                data-testid="mockup-color-chip-original"
                aria-pressed={selectedColorSlugs.includes('original')}
                onClick={() => onToggleColorSlug('original')}
                className={cn(
                  'min-h-7 rounded-full border px-2.5 py-1 text-[11px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  selectedColorSlugs.includes('original')
                    ? 'border-primary bg-accent font-medium text-accent-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                Original
              </button>
              {distinctColors.slice(0, 12).map((c) => {
                const active = selectedColorSlugs.includes(c.slug);
                const swatch = familySwatchesBySlug.get(c.slug);
                const exact = activeExactBySlug.get(c.slug);
                const patternTag =
                  c.textilePattern === 'PATTERNED'
                    ? exact
                      ? 'Exact'
                      : swatch
                        ? 'Swatch'
                        : c.contrastSpec
                          ? 'Contrast'
                          : 'No swatch'
                    : null;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    title={c.name}
                    aria-pressed={active}
                    data-testid={`mockup-color-chip-${c.slug}`}
                    onClick={() => onToggleColorSlug(c.slug)}
                    className={cn(
                      'inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary bg-accent font-medium text-accent-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {swatch ? (
                      <img
                        src={`/api/creative/reference-photos/${encodeURIComponent(swatch.id)}/image`}
                        alt=""
                        className="size-3 rounded-full border border-border object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="size-3 rounded-full border border-border"
                        style={
                          c.contrastSpec
                            ? {
                                background: `linear-gradient(90deg, ${c.contrastSpec.bodyHex} 50%, ${c.contrastSpec.accentHex} 50%)`,
                              }
                            : { backgroundColor: c.hex }
                        }
                      />
                    )}
                    <span className="max-w-20 truncate">{c.name}</span>
                    {patternTag ? (
                      <span className="rounded bg-muted px-1 text-[9px] text-muted-foreground">
                        {patternTag}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleSceneOptions}
              className="px-2 text-[11px] text-muted-foreground"
            >
              {showSceneOptions ? 'Hide' : 'Customize'} scene &amp; prompt
            </Button>
            <Button
              type="button"
              size="lg"
              data-testid="generate-guided-mockup-btn"
              disabled={generatingMockups || (!selectedArtworkId && artworks.length === 0)}
              onClick={() => void onGenerateMockups()}
              className="w-full sm:w-auto"
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              {generatingMockups ? 'Generating...' : 'Place Artwork & Generate Mockup'}
            </Button>
          </div>

          {showSceneOptions ? (
            <div className="space-y-2.5 rounded-lg border border-border bg-muted/30 p-3">
              <div className="space-y-1">
                <Label htmlFor="studio-scene-style">Scene Style</Label>
                <select
                  id="studio-scene-style"
                  aria-label="Scene Style"
                  value={scenePreset}
                  onChange={(e) => onChangeScenePreset(e.target.value as '' | MockupScenePreset)}
                  className="h-[var(--ui-control-h,2rem)] w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {SCENE_OPTIONS.map((opt) => (
                    <option key={opt.value || 'match'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="studio-output-quality">Output Quality</Label>
                <select
                  id="studio-output-quality"
                  aria-label="Output Quality"
                  value={outputQuality}
                  onChange={(e) => onChangeOutputQuality(e.target.value as GuidedOutputQuality)}
                  className="h-[var(--ui-control-h,2rem)] w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="STANDARD_2K">Standard 2K (Nano Banana 2.1)</option>
                  <option value="HERO_PRO">Hero Pro 2K (Nano Banana Pro)</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="studio-custom-prompt">Optional Styling Prompt</Label>
                <Input
                  id="studio-custom-prompt"
                  type="text"
                  value={customPrompt}
                  onChange={(e) => onChangeCustomPrompt(e.target.value)}
                  placeholder="e.g. Soft studio daylight"
                />
              </div>
            </div>
          ) : null}
        </div>

        {generatedMockups.length > 0 ? (
          <div className="space-y-3 border-t border-border pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                Generated Mockups ({generatedMockups.length})
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpenLightbox(0)}
                  className="h-7 px-2 text-[11px]"
                >
                  Inspect All ({generatedMockups.length})
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  data-testid="clear-guided-mockups-btn"
                  onClick={onClearMockups}
                  className="h-7 px-2 text-[11px] text-destructive"
                >
                  Clear all
                </Button>
              </div>
            </div>

            <div data-testid="guided-mockup-gallery" className="grid gap-3">
              {generatedMockups.map((item, idx) => {
                const dataUrl = `data:${item.response.mimeType};base64,${item.response.previewBase64}`;
                return (
                  <div
                    key={item.id}
                    data-testid="guided-mockup-card"
                    className="group space-y-2 rounded-lg border border-border bg-card p-2.5"
                  >
                    <button
                      type="button"
                      data-testid="guided-mockup-open-lightbox-btn"
                      data-canvas="light"
                      aria-label={`View full size ${placementLabel(item.placement)} mockup (${item.colorLabel})`}
                      onClick={() => onOpenLightbox(idx)}
                      className="cilqe-mockup-canvas relative block h-52 w-full cursor-zoom-in overflow-hidden rounded border border-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <img
                        data-testid="guided-mockup-preview-img"
                        src={dataUrl}
                        alt={`Generated ${placementLabel(item.placement)} mockup (${item.colorLabel})`}
                        className="size-full object-contain transition duration-200 group-hover:scale-[1.02]"
                      />
                      <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                        <ZoomIn className="size-3" aria-hidden="true" />
                        Full Size
                      </span>
                    </button>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 text-muted-foreground">
                        {item.colorHex ? (
                          <span
                            aria-hidden="true"
                            className="inline-block size-3 rounded-full border border-border"
                            style={{ backgroundColor: item.colorHex }}
                          />
                        ) : null}
                        <span>
                          <strong className="text-foreground">
                            {placementLabel(item.placement)}
                          </strong>{' '}
                          &bull; {item.colorLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.response.usedSyntheticGuide ? (
                          <Badge data-testid="synthetic-guide-badge" variant="info">
                            Synthetic Guide
                          </Badge>
                        ) : null}
                        <Badge variant="success">{item.response.engine}</Badge>
                        <a
                          href={dataUrl}
                          download={`mockup-${item.placement}.webp`}
                          className="inline-flex min-h-6 items-center px-1 text-primary hover:underline"
                        >
                          Download
                        </a>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          data-testid="remove-guided-mockup-btn"
                          onClick={() => onRemoveMockup(item.id)}
                          className="h-7 px-1.5 text-[10px] text-destructive"
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

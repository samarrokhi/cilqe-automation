'use client';

import type {
  BlankCategory,
  PrintPlacement,
  PrintSpecDocumentDto,
  PrintSpecProvenance,
  PrintSpecRiskTier,
  PrintSpecSuggestionDto,
  PrintZoneVisualCalibrationDto,
  ProductReferencePhotoDto,
  ProductTemplatePrintZoneDto,
} from '@cilqe/generated-types';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import {
  derivePrintSpecProvenanceClient,
  getAnatomicalPlacementGuidanceClient,
} from '@/lib/print-spec-policy-client';
import {
  VisualPrintZoneCalibrator,
  buildDefaultVisualCalibration,
} from '../VisualPrintZoneCalibrator';
import { formatMatchConfidenceBadge, placementLabel } from '../wizard-helpers';

function toBffCreativeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('/api/creative/')) return url;
  if (url.startsWith('/v1/')) return `/api/creative/${url.slice(4)}`;
  return url;
}

export interface PrintZoneSpecsAndCalibrationPanelProps {
  readonly category: BlankCategory;
  readonly activeLabel: string;
  readonly activeZone: ProductTemplatePrintZoneDto;
  readonly activePhotos: readonly ProductReferencePhotoDto[];
  readonly activeBasePhoto: ProductReferencePhotoDto | null;
  readonly activeGuides: readonly PrintSpecDocumentDto[];
  readonly activeSpecIds: readonly string[];
  readonly activeRiskTier: PrintSpecRiskTier;
  readonly activeProvenanceBadge: { readonly label: string; readonly className: string };
  readonly activeRiskBadge: { readonly label: string; readonly className: string };
  readonly activeSafeMarginEval: {
    readonly unverifiedSafeMarginApplied: boolean;
    readonly effectiveSafeMarginPx: number;
  };
  readonly parsingSpecs: boolean;
  readonly showVisualCalibrator: boolean;
  readonly downloadingGrid: boolean;
  readonly copiedInquiryText: string | null;
  readonly loadingSuggestions: boolean;
  readonly suggestions: readonly PrintSpecSuggestionDto[];
  readonly showAdvancedSpecs: boolean;
  readonly onUploadGuides: (files: FileList | null) => Promise<void>;
  readonly onRemoveGuide: (guideId: string) => void;
  readonly onSyncDetectedAreas: (guide: PrintSpecDocumentDto) => void;
  readonly onToggleVisualCalibrator: (open: boolean) => void;
  readonly onDownloadCalibrationGrid: () => Promise<void>;
  readonly onOpenSampleModal: () => void;
  readonly onCopySupplierInquiry: () => Promise<void>;
  readonly onDismissInquiryText: () => void;
  readonly onReuseSuggestedSpec: (suggestion: PrintSpecSuggestionDto) => void;
  readonly onToggleAdvancedSpecs: () => void;
  readonly onUpdateZone: (
    placement: PrintPlacement,
    patch: Partial<ProductTemplatePrintZoneDto> & {
      specProvenance?: PrintSpecProvenance;
      visualCalibration?: PrintZoneVisualCalibrationDto | null;
    },
  ) => void;
}

export function PrintZoneSpecsAndCalibrationPanel({
  category,
  activeLabel,
  activeZone,
  activePhotos,
  activeBasePhoto,
  activeGuides,
  activeSpecIds,
  activeRiskTier,
  activeProvenanceBadge,
  activeRiskBadge,
  activeSafeMarginEval,
  parsingSpecs,
  showVisualCalibrator,
  downloadingGrid,
  copiedInquiryText,
  loadingSuggestions,
  suggestions,
  showAdvancedSpecs,
  onUploadGuides,
  onRemoveGuide,
  onSyncDetectedAreas,
  onToggleVisualCalibrator,
  onDownloadCalibrationGrid,
  onOpenSampleModal,
  onCopySupplierInquiry,
  onDismissInquiryText,
  onReuseSuggestedSpec,
  onToggleAdvancedSpecs,
  onUpdateZone,
}: PrintZoneSpecsAndCalibrationPanelProps) {
  return (
    <Card className="h-full border-border bg-card">
      <CardHeader className="gap-2 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-sm font-semibold text-foreground">
            2. Print Guides &amp; Calibration ({activeGuides.length})
          </CardTitle>
          <span
            data-testid="zone-spec-provenance-badge"
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${activeProvenanceBadge.className}`}
          >
            {activeProvenanceBadge.label}
          </span>
          <span
            data-testid="zone-risk-tier-badge"
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${activeRiskBadge.className}`}
          >
            {activeRiskBadge.label}
          </span>
        </div>
        <CardDescription className="text-[11px]">
          Upload PDF or image placement guides, visually calibrate bounds, or verify a physical
          sample order.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <FileDropzone
          inputTestId="print-spec-file-input"
          label="+ Upload Print Guides (PDF / IMG)"
          busyLabel="Parsing Guides..."
          hint="Drop supplier PDF dielines or PNG/JPEG/WebP diagrams"
          accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
          multiple
          disabled={parsingSpecs}
          onFilesSelected={(files) => {
            void onUploadGuides(files);
          }}
        />

        {activeGuides.length > 0 ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {activeGuides.map((guide) => (
              <div
                key={guide.id}
                data-testid="print-guide-card"
                className="flex gap-2.5 rounded-lg border border-border bg-muted/25 p-2.5"
              >
                <div
                  data-canvas="light"
                  className="cilqe-mockup-canvas flex size-16 shrink-0 items-center justify-center overflow-hidden rounded border border-border"
                >
                  <img
                    src={toBffCreativeUrl(guide.previewUrl) ?? ''}
                    alt={guide.sourceFilename}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1 text-[11px]">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className="truncate font-semibold text-foreground"
                      title={guide.sourceFilename}
                    >
                      {guide.sourceFilename}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemoveGuide(guide.id)}
                      className="h-7 shrink-0 px-1.5 text-[10px] text-foreground hover:bg-destructive/15"
                    >
                      Remove
                    </Button>
                  </div>
                  <p className="text-primary">
                    {guide.detectedAreas
                      .map(
                        (a) =>
                          `${placementLabel(a.placement)}: ${a.widthInches}×${a.heightInches} in (${a.widthCm}×${a.heightCm} cm)`,
                      )
                      .join(' · ')}
                  </p>
                  {guide.parserNotes.length > 0 ? (
                    <details className="text-muted-foreground">
                      <summary className="cursor-pointer text-[10px] hover:text-foreground">
                        Parser details ({guide.confidence} confidence)
                      </summary>
                      <p className="mt-1 text-[10px]">{guide.parserNotes.join(' · ')}</p>
                    </details>
                  ) : null}
                  {guide.detectedAreas.length > 1 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onSyncDetectedAreas(guide)}
                      className="h-7 text-[10px]"
                    >
                      Sync All {guide.detectedAreas.length} Detected Sides
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            data-testid="missing-print-guide-callout"
            className="space-y-3 rounded-lg border border-warning/45 bg-warning/10 p-3.5 text-xs"
          >
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <AlertTriangle className="size-3.5 text-warning" aria-hidden="true" />
                No supplier printing guide attached for {activeLabel}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {getAnatomicalPlacementGuidanceClient(
                  category,
                  activeZone.placement,
                  activeZone.visualCalibration?.region.anchorMode,
                )}
              </p>
              {activeRiskTier !== 'TIER_1_PLATEN' ? (
                <p className="text-[11px] font-medium text-foreground">
                  {activeRiskTier === 'TIER_3_STRUCTURAL'
                    ? 'Tier 3 structural blank: attach an official supplier dieline or verify a physical calibration sample before publishing live offers.'
                    : 'Tier 2 geometry-sensitive blank: visually mark the print area & exclusion zones and validate with a sample before live launch.'}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="open-visual-calibrator-btn"
                disabled={activePhotos.length === 0}
                title={
                  activePhotos.length === 0
                    ? `Upload a ${activeLabel} reference photo in Section 1 first`
                    : undefined
                }
                onClick={() => {
                  const opening = !showVisualCalibrator;
                  if (opening && !activeZone.visualCalibration && activeBasePhoto) {
                    const seeded = buildDefaultVisualCalibration(
                      activeBasePhoto.id,
                      category,
                      activeZone.placement,
                    );
                    onUpdateZone(activeZone.placement, {
                      visualCalibration: seeded,
                      specProvenance: 'VISUAL_CALIBRATED',
                      riskTier: activeRiskTier,
                    });
                  }
                  onToggleVisualCalibrator(opening);
                }}
              >
                <Ruler className="size-3.5" aria-hidden="true" />
                {showVisualCalibrator
                  ? 'Hide Visual Calibrator'
                  : activeZone.visualCalibration
                    ? 'Edit Visual Print Area'
                    : 'Mark Print Area Visually'}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="download-calibration-grid-btn"
                disabled={downloadingGrid}
                onClick={() => void onDownloadCalibrationGrid()}
              >
                <Download className="size-3.5" aria-hidden="true" />
                {downloadingGrid ? 'Rendering...' : 'Download Calibration Grid (300 DPI PNG)'}
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="open-sample-verification-btn"
                onClick={onOpenSampleModal}
              >
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {activeZone.latestSampleVerification
                  ? 'Update Sample Verification'
                  : 'Log Sample Verification'}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-testid="copy-supplier-inquiry-btn"
                onClick={() => void onCopySupplierInquiry()}
              >
                <ClipboardCopy className="size-3.5" aria-hidden="true" />
                Copy Supplier Spec Inquiry
              </Button>
            </div>

            {activeZone.latestSampleVerification ? (
              <div
                data-testid="sample-verification-summary"
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-success/45 bg-success/15 px-3 py-2 text-[11px] text-foreground"
              >
                <span>
                  <strong>Sample Verified:</strong>{' '}
                  {activeZone.latestSampleVerification.measuredWidthInches}&times;
                  {activeZone.latestSampleVerification.measuredHeightInches}&Prime;
                  {activeZone.latestSampleVerification.sampleOrderRef
                    ? ` · Order ${activeZone.latestSampleVerification.sampleOrderRef}`
                    : ''}
                  {activeZone.latestSampleVerification.notes
                    ? ` — ${activeZone.latestSampleVerification.notes}`
                    : ''}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  by {activeZone.latestSampleVerification.verifiedBy}
                </span>
              </div>
            ) : null}

            {copiedInquiryText ? (
              <div className="space-y-1.5 rounded border border-border bg-card p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-foreground">
                    Supplier Spec Inquiry Template
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onDismissInquiryText}
                    className="h-7 px-2 text-[10px]"
                  >
                    Dismiss
                  </Button>
                </div>
                <pre
                  data-testid="supplier-inquiry-preview"
                  className="max-h-36 overflow-auto whitespace-pre-wrap rounded bg-muted/40 p-2 font-mono text-[10px] text-foreground"
                >
                  {copiedInquiryText}
                </pre>
              </div>
            ) : null}

            {loadingSuggestions ? (
              <p className="text-[11px] text-muted-foreground">
                Checking library for matching reusable print guides...
              </p>
            ) : suggestions.length > 0 ? (
              <div
                data-testid="print-spec-suggestions-panel"
                className="space-y-2 rounded border border-info/45 bg-info/10 p-3"
              >
                <p className="text-[11px] font-semibold text-foreground">
                  Matching Reusable Print Guides ({suggestions.length})
                </p>
                <div className="space-y-2">
                  {suggestions.map((suggestion) => {
                    const confBadge = formatMatchConfidenceBadge(suggestion.matchConfidence);
                    return (
                      <div
                        key={suggestion.spec.id}
                        data-testid="print-spec-suggestion-card"
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-card p-2.5"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${confBadge.className}`}
                            >
                              {confBadge.label}
                            </span>
                            <span className="truncate text-[11px] font-medium text-foreground">
                              {suggestion.spec.sourceFilename}
                            </span>
                          </div>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {suggestion.matchReason}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid="reuse-print-spec-btn"
                          onClick={() => onReuseSuggestedSpec(suggestion)}
                        >
                          Reuse This Guide
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {showVisualCalibrator && activePhotos.length > 0 ? (
              <VisualPrintZoneCalibrator
                photos={activePhotos}
                category={category}
                placement={activeZone.placement}
                widthInches={activeZone.widthInches}
                heightInches={activeZone.heightInches}
                value={activeZone.visualCalibration}
                onChange={(nextCal) =>
                  onUpdateZone(activeZone.placement, {
                    visualCalibration: nextCal,
                    specProvenance: derivePrintSpecProvenanceClient({
                      printSpecIds: [...activeSpecIds],
                      legacyPrintSpecId: activeZone.printSpecId ?? null,
                      hasVisualCalibration: Boolean(nextCal),
                    }),
                    riskTier: activeRiskTier,
                  })
                }
              />
            ) : null}
          </div>
        )}

        {/* Physical Print Size (Slider + Numeric WCAG 2.5.7) & Placement Notes */}
        <div className="space-y-3 border-t border-border pt-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`zone-width-${activeZone.placement}`}>Width (in)</Label>
                <Input
                  id={`zone-width-${activeZone.placement}`}
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="48"
                  value={activeZone.widthInches}
                  onChange={(e) => {
                    const nextW = Math.max(0.5, Number(e.target.value) || 0.5);
                    const demoteSample =
                      activeZone.specProvenance === 'SAMPLE_VERIFIED' && activeGuides.length === 0;
                    onUpdateZone(activeZone.placement, {
                      widthInches: nextW,
                      ...(demoteSample ||
                      (activeGuides.length === 0 && !activeZone.visualCalibration)
                        ? {
                            specProvenance: 'MANUAL_ESTIMATE',
                            latestSampleVerification: null,
                            riskTier: activeRiskTier,
                          }
                        : {}),
                    });
                  }}
                  className="w-20 text-right font-mono"
                />
              </div>
              <Slider
                aria-label="Print width slider (inches)"
                min={1}
                max={36}
                step={0.5}
                value={[Math.min(36, Math.max(1, activeZone.widthInches))]}
                onValueChange={([val]) => {
                  if (typeof val !== 'number') return;
                  const demoteSample =
                    activeZone.specProvenance === 'SAMPLE_VERIFIED' && activeGuides.length === 0;
                  onUpdateZone(activeZone.placement, {
                    widthInches: val,
                    ...(demoteSample ||
                    (activeGuides.length === 0 && !activeZone.visualCalibration)
                      ? {
                          specProvenance: 'MANUAL_ESTIMATE',
                          latestSampleVerification: null,
                          riskTier: activeRiskTier,
                        }
                      : {}),
                  });
                }}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`zone-height-${activeZone.placement}`}>Height (in)</Label>
                <Input
                  id={`zone-height-${activeZone.placement}`}
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="48"
                  value={activeZone.heightInches}
                  onChange={(e) => {
                    const nextH = Math.max(0.5, Number(e.target.value) || 0.5);
                    const demoteSample =
                      activeZone.specProvenance === 'SAMPLE_VERIFIED' && activeGuides.length === 0;
                    onUpdateZone(activeZone.placement, {
                      heightInches: nextH,
                      ...(demoteSample ||
                      (activeGuides.length === 0 && !activeZone.visualCalibration)
                        ? {
                            specProvenance: 'MANUAL_ESTIMATE',
                            latestSampleVerification: null,
                            riskTier: activeRiskTier,
                          }
                        : {}),
                    });
                  }}
                  className="w-20 text-right font-mono"
                />
              </div>
              <Slider
                aria-label="Print height slider (inches)"
                min={1}
                max={36}
                step={0.5}
                value={[Math.min(36, Math.max(1, activeZone.heightInches))]}
                onValueChange={([val]) => {
                  if (typeof val !== 'number') return;
                  const demoteSample =
                    activeZone.specProvenance === 'SAMPLE_VERIFIED' && activeGuides.length === 0;
                  onUpdateZone(activeZone.placement, {
                    heightInches: val,
                    ...(demoteSample ||
                    (activeGuides.length === 0 && !activeZone.visualCalibration)
                      ? {
                          specProvenance: 'MANUAL_ESTIMATE',
                          latestSampleVerification: null,
                          riskTier: activeRiskTier,
                        }
                      : {}),
                  });
                }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor={`zone-notes-${activeZone.placement}`}>
              Placement Instructions (for AI)
            </Label>
            <Input
              id={`zone-notes-${activeZone.placement}`}
              type="text"
              data-testid="placement-notes-input"
              value={activeZone.placementNotes ?? ''}
              onChange={(e) =>
                onUpdateZone(activeZone.placement, {
                  placementNotes: e.target.value || null,
                })
              }
              placeholder="e.g. Centered on upper chest, 3 in below collar"
            />
          </div>

          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleAdvancedSpecs}
              className="gap-1.5 px-2 text-[11px] text-muted-foreground"
            >
              <SlidersHorizontal className="size-3" aria-hidden="true" />
              {showAdvancedSpecs ? 'Hide' : 'Show'} advanced print specs ({activeZone.minDpi} DPI
              &middot; {Math.round(activeZone.widthInches * activeZone.minDpi)}&times;
              {Math.round(activeZone.heightInches * activeZone.minDpi)} px min)
            </Button>
            {showAdvancedSpecs ? (
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor={`zone-dpi-${activeZone.placement}`}>Min DPI</Label>
                  <Input
                    id={`zone-dpi-${activeZone.placement}`}
                    type="number"
                    min={300}
                    step={10}
                    value={activeZone.minDpi}
                    onChange={(e) =>
                      onUpdateZone(activeZone.placement, {
                        minDpi: Math.max(300, Math.round(Number(e.target.value) || 300)),
                      })
                    }
                  />
                </div>
                <div className="flex flex-col justify-end text-xs">
                  <span className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 font-mono text-[11px] text-foreground">
                    Min: {Math.round(activeZone.widthInches * activeZone.minDpi)}&times;
                    {Math.round(activeZone.heightInches * activeZone.minDpi)} px
                  </span>
                </div>
                {activeSafeMarginEval.unverifiedSafeMarginApplied ? (
                  <div className="flex flex-col justify-end text-xs">
                    <span className="rounded-md border border-warning/45 bg-warning/15 px-2.5 py-1.5 text-[11px] text-foreground">
                      Safe margin: {activeSafeMarginEval.effectiveSafeMarginPx} px (+50%)
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

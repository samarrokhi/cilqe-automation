'use client';

import type {
  PatternSubtype,
  ProductReferencePhotoDto,
  ReferencePhotoRole,
} from '@cilqe/generated-types';
import { Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FileDropzone } from '@/components/ui/file-dropzone';

import { type DistinctColorEntry } from '../wizard-helpers';

export type StudioColorwayEntry = DistinctColorEntry;

export interface ReferencePhotosAndPatternsPanelProps {
  readonly activeLabel: string;
  readonly sourceCodes: readonly string[];
  readonly activePhotos: readonly ProductReferencePhotoDto[];
  readonly activeBasePhoto: ProductReferencePhotoDto | null;
  readonly patternedColors: readonly DistinctColorEntry[];
  readonly activeExactBySlug: ReadonlyMap<string, ProductReferencePhotoDto>;
  readonly familySwatchesBySlug: ReadonlyMap<string, ProductReferencePhotoDto>;
  readonly uploadingPhotos: boolean;
  readonly deletingPhotoId: string | null;
  readonly synthesizingColorSlug: string | null;
  readonly onUploadPhotos: (
    files: FileList | null,
    roleMeta?: {
      readonly photoRole: ReferencePhotoRole;
      readonly colorSlug: string;
      readonly colorName: string;
      readonly patternSubtype: PatternSubtype | null;
    },
  ) => Promise<void>;
  readonly onDeletePhoto: (photoId: string) => Promise<void>;
  readonly onSynthesizePatternedBlank: (color: DistinctColorEntry) => Promise<void>;
}

export function ReferencePhotosAndPatternsPanel({
  activeLabel,
  sourceCodes,
  activePhotos,
  activeBasePhoto,
  patternedColors,
  activeExactBySlug,
  familySwatchesBySlug,
  uploadingPhotos,
  deletingPhotoId,
  synthesizingColorSlug,
  onUploadPhotos,
  onDeletePhoto,
  onSynthesizePatternedBlank,
}: ReferencePhotosAndPatternsPanelProps) {
  return (
    <Card className="h-full border-border bg-card">
      <CardHeader className="gap-2 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-sm font-semibold text-foreground">
              1. Product Photos &mdash; {activeLabel} ({activePhotos.length})
            </CardTitle>
            {sourceCodes.length > 0 ? (
              <Badge
                variant="secondary"
                title={sourceCodes.join(', ')}
                className="cursor-help text-[10px]"
              >
                {sourceCodes.length} supplier code{sourceCodes.length === 1 ? '' : 's'}
              </Badge>
            ) : null}
          </div>
        </div>
        <CardDescription className="text-[11px]">
          Upload photos showing the {activeLabel.toLowerCase()} side where prints will appear.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <FileDropzone
          inputTestId="reference-photo-file-input"
          label={`+ Upload ${activeLabel} Photos`}
          busyLabel="Uploading Photos..."
          hint="Drop PNG, JPEG, or WebP product photos (multiple allowed)"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={uploadingPhotos}
          onFilesSelected={(files) => {
            void onUploadPhotos(files);
          }}
        />

        {activePhotos.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-5 text-center text-xs text-muted-foreground">
            No {activeLabel.toLowerCase()} photos uploaded yet. Upload 1+ product images above to
            enable guided AI mockup placement.
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {activePhotos.map((photo) => (
              <div
                key={photo.id}
                data-testid="reference-photo-card"
                className="overflow-hidden rounded-lg border border-border bg-card shadow-xs"
              >
                <div
                  data-canvas="dark"
                  className="cilqe-mockup-canvas flex h-32 items-center justify-center overflow-hidden p-1.5"
                >
                  <img
                    src={`/api/creative/reference-photos/${encodeURIComponent(photo.id)}/image`}
                    alt={photo.label}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="space-y-1 p-2 text-[11px]">
                  <p className="truncate font-medium text-foreground" title={photo.label}>
                    {photo.label}
                  </p>
                  <div className="flex items-center justify-between gap-1 text-muted-foreground">
                    <span className="truncate">
                      {photo.widthPx}&times;{photo.heightPx}
                      {photo.photoRole === 'COLORWAY_EXACT' && photo.colorSlug
                        ? ` · ${photo.colorSlug}`
                        : ''}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={deletingPhotoId === photo.id}
                      onClick={() => void onDeletePhoto(photo.id)}
                      className="h-7 px-1.5 text-[10px] text-foreground hover:bg-destructive/15"
                    >
                      <Trash2 className="size-3 text-destructive" aria-hidden="true" />
                      <span>{deletingPhotoId === photo.id ? '...' : 'Remove'}</span>
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {patternedColors.length > 0 ? (
          <div
            data-testid="patterned-colorways-panel"
            className="space-y-3 rounded-lg border border-warning/45 bg-warning/10 p-3.5"
          >
            <div>
              <h4 className="text-xs font-semibold text-foreground">
                Specialty &amp; Patterned Colors ({patternedColors.length})
              </h4>
              <p className="text-[11px] text-muted-foreground">
                Upload an exact photo, fabric swatch, or synthesize a cached patterned blank from
                your {activeLabel} base photo.
              </p>
            </div>
            <div className="space-y-2">
              {patternedColors.map((pc) => {
                const exactPhoto = activeExactBySlug.get(pc.slug);
                const swatchPhoto = familySwatchesBySlug.get(pc.slug);
                const canSynthesize =
                  Boolean(activeBasePhoto) && (Boolean(swatchPhoto) || Boolean(pc.contrastSpec));
                const badgeLabel = exactPhoto
                  ? 'Exact Photo'
                  : swatchPhoto
                    ? 'Swatch Ready'
                    : pc.contrastSpec
                      ? 'Auto Contrast'
                      : 'Needs Swatch';

                return (
                  <div
                    key={pc.slug}
                    data-testid={`patterned-color-card-${pc.slug}`}
                    className="space-y-2 rounded-lg border border-border bg-card p-2.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {swatchPhoto ? (
                          <img
                            src={`/api/creative/reference-photos/${encodeURIComponent(swatchPhoto.id)}/image`}
                            alt={pc.name}
                            className="size-5 shrink-0 rounded-full border border-border object-cover"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="size-5 shrink-0 rounded-full border border-border"
                            style={
                              pc.contrastSpec
                                ? {
                                    background: `linear-gradient(90deg, ${pc.contrastSpec.bodyHex} 50%, ${pc.contrastSpec.accentHex} 50%)`,
                                  }
                                : { backgroundColor: pc.hex }
                            }
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">{pc.name}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {pc.patternSubtype ?? 'PATTERNED'}
                            {pc.contrastSpec ? ` · ${pc.contrastSpec.accentZone}` : ''}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={
                          exactPhoto
                            ? 'success'
                            : swatchPhoto || pc.contrastSpec
                              ? 'info'
                              : 'warning'
                        }
                        className="text-[10px]"
                      >
                        {badgeLabel}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="inline-flex min-h-7 cursor-pointer items-center rounded border border-input bg-background px-2 py-1 text-[10px] font-medium text-foreground hover:bg-accent focus-within:ring-2 focus-within:ring-ring">
                        <span>Exact Photo</span>
                        <input
                          type="file"
                          data-testid={`exact-photo-input-${pc.slug}`}
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingPhotos}
                          onChange={(e) => {
                            void onUploadPhotos(e.target.files, {
                              photoRole: 'COLORWAY_EXACT',
                              colorSlug: pc.slug,
                              colorName: pc.name,
                              patternSubtype: pc.patternSubtype ?? null,
                            });
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                      <label className="inline-flex min-h-7 cursor-pointer items-center rounded border border-input bg-background px-2 py-1 text-[10px] font-medium text-foreground hover:bg-accent focus-within:ring-2 focus-within:ring-ring">
                        <span>{swatchPhoto ? 'Replace Swatch' : 'Upload Swatch'}</span>
                        <input
                          type="file"
                          data-testid={`pattern-swatch-input-${pc.slug}`}
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingPhotos}
                          onChange={(e) => {
                            void onUploadPhotos(e.target.files, {
                              photoRole: 'PATTERN_SWATCH',
                              colorSlug: pc.slug,
                              colorName: pc.name,
                              patternSubtype: pc.patternSubtype ?? null,
                            });
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        data-testid={`synthesize-blank-btn-${pc.slug}`}
                        disabled={!canSynthesize || synthesizingColorSlug === pc.slug}
                        onClick={() => void onSynthesizePatternedBlank(pc)}
                        className="h-7 text-[10px]"
                      >
                        {synthesizingColorSlug === pc.slug
                          ? 'Synthesizing...'
                          : 'Generate Patterned Blank'}
                      </Button>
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

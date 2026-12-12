import { normalizeColorSlug } from '@cilqe/domain-primitives';
import type {
  ColorwayContrastSpecDto,
  PatternSubtype,
  ProductReferencePhotoDto,
  ReferencePhotoRole,
  TextilePattern,
} from '@cilqe/generated-types';

export const MAX_REFERENCE_PHOTO_BYTES = 25 * 1024 * 1024;
export const MIN_REFERENCE_PHOTO_DIMENSION_PX = 200;

const ALLOWED_REFERENCE_VIEWS = new Set([
  'front',
  'back',
  'sleeve_left',
  'sleeve_right',
  'neck_outer',
  'neck_inner',
  'angle',
  'detail',
]);

const ALLOWED_REFERENCE_ROLES = new Set<ReferencePhotoRole>([
  'PRODUCT_BASE',
  'COLORWAY_EXACT',
  'PATTERN_SWATCH',
]);

export function normalizeReferencePhotoView(raw?: string): string {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (ALLOWED_REFERENCE_VIEWS.has(normalized)) {
    return normalized;
  }
  return normalized || 'front';
}

export function normalizeReferencePhotoRole(raw?: string | null): ReferencePhotoRole {
  const normalized = (raw ?? '').trim().toUpperCase() as ReferencePhotoRole;
  if (ALLOWED_REFERENCE_ROLES.has(normalized)) {
    return normalized;
  }
  return 'PRODUCT_BASE';
}

export type GuidedColorResolutionMode =
  | 'EXACT_PHOTO'
  | 'SWATCH_TRANSFER'
  | 'CONTRAST_SPLIT'
  | 'SOLID_RECOLOR'
  | 'ORIGINAL';

export interface ResolveGuidedReferencePhotosInput {
  readonly photos: readonly ProductReferencePhotoDto[];
  readonly view: string;
  readonly colorSlug?: string;
  readonly colorHex?: string;
  readonly colorName?: string;
  readonly textilePattern?: TextilePattern;
  readonly patternSubtype?: PatternSubtype;
  readonly contrastSpec?: ColorwayContrastSpecDto;
}

export interface ResolvedGuidedReferencePhotos {
  readonly mode: GuidedColorResolutionMode;
  readonly basePhotos: ProductReferencePhotoDto[];
  readonly swatchPhoto: ProductReferencePhotoDto | null;
  readonly skipRecolor: boolean;
}

function sortPhotosByView(
  photos: readonly ProductReferencePhotoDto[],
  targetView: string,
): ProductReferencePhotoDto[] {
  return [...photos].sort((a, b) => {
    const aMatch = a.view.toLowerCase() === targetView ? 0 : 1;
    const bMatch = b.view.toLowerCase() === targetView ? 0 : 1;
    return aMatch - bMatch;
  });
}

/**
 * Resolves the optimal reference photos and color-conditioning mode for a target
 * `(view, colorSlug)` without leaking fabric swatches into product base slots or
 * mixing mismatched colorway exact photos.
 */
export function resolveGuidedReferencePhotos(
  input: ResolveGuidedReferencePhotosInput,
): ResolvedGuidedReferencePhotos {
  const targetView = normalizeReferencePhotoView(input.view);
  const targetSlug = normalizeColorSlug(input.colorName, input.colorSlug);

  const exactPhotos: ProductReferencePhotoDto[] = [];
  const swatchPhotos: ProductReferencePhotoDto[] = [];
  const productBasePhotos: ProductReferencePhotoDto[] = [];

  for (const photo of input.photos) {
    const role = normalizeReferencePhotoRole(photo.photoRole);
    if (role === 'COLORWAY_EXACT') {
      exactPhotos.push(photo);
    } else if (role === 'PATTERN_SWATCH') {
      swatchPhotos.push(photo);
    } else {
      productBasePhotos.push(photo);
    }
  }

  const sortedBases = sortPhotosByView(productBasePhotos, targetView);
  const fallbackAllNonSwatch =
    sortedBases.length > 0 ? sortedBases : sortPhotosByView(exactPhotos, targetView);

  if (targetSlug) {
    const exactSameColor = exactPhotos.filter(
      (p) => normalizeColorSlug(undefined, p.colorSlug) === targetSlug,
    );
    const exactSameView = exactSameColor.filter((p) => p.view.toLowerCase() === targetView);
    if (exactSameView.length > 0) {
      return {
        mode: 'EXACT_PHOTO',
        basePhotos: exactSameView,
        swatchPhoto: null,
        skipRecolor: true,
      };
    }

    const matchingSwatch = swatchPhotos.find(
      (p) => normalizeColorSlug(undefined, p.colorSlug) === targetSlug,
    );
    if (matchingSwatch) {
      const basesForTransfer =
        sortedBases.length > 0
          ? sortedBases
          : exactSameColor.length > 0
            ? sortPhotosByView(exactSameColor, targetView)
            : fallbackAllNonSwatch;
      if (basesForTransfer.length > 0) {
        return {
          mode: 'SWATCH_TRANSFER',
          basePhotos: basesForTransfer,
          swatchPhoto: matchingSwatch,
          skipRecolor: false,
        };
      }
    }

    if (exactSameColor.length > 0 && sortedBases.length === 0) {
      return {
        mode: 'EXACT_PHOTO',
        basePhotos: sortPhotosByView(exactSameColor, targetView),
        swatchPhoto: null,
        skipRecolor: true,
      };
    }
  }

  if (!input.colorHex && !input.colorName) {
    return {
      mode: 'ORIGINAL',
      basePhotos: fallbackAllNonSwatch,
      swatchPhoto: null,
      skipRecolor: true,
    };
  }

  if (input.contrastSpec || input.patternSubtype === 'CONTRAST_TRIM') {
    return {
      mode: 'CONTRAST_SPLIT',
      basePhotos: fallbackAllNonSwatch,
      swatchPhoto: null,
      skipRecolor: false,
    };
  }

  return {
    mode: 'SOLID_RECOLOR',
    basePhotos: fallbackAllNonSwatch,
    swatchPhoto: null,
    skipRecolor: false,
  };
}

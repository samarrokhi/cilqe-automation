import { normalizeBlankManufacturerToken } from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  PrintPlacement,
  PrintSpecDocumentDto,
  PrintSpecExtractedAreaDto,
  PrintSpecMatchConfidence,
  PrintSpecParseConfidence,
  PrintSpecSuggestionDto,
} from '@cilqe/generated-types';

export const MAX_PRINT_SPEC_BYTES = 25 * 1024 * 1024;
export const DEFAULT_PRINT_SPEC_DPI = 300;
export const CM_PER_INCH = 2.54;
export const PDF_POINTS_PER_INCH = 72;
export const MAX_CALIBRATION_GRID_SIDE_PX = 10_000;
export const MAX_CALIBRATION_GRID_TOTAL_PIXELS = 64_000_000;

export function roundInches(value: number): number {
  return Math.round(value * 100) / 100;
}

export function roundCm(value: number): number {
  return Math.round(value * 10) / 10;
}

export function buildExtractedArea(input: {
  readonly placement: PrintPlacement;
  readonly label?: string;
  readonly widthInches: number;
  readonly heightInches: number;
  readonly minDpi?: number;
  readonly confidence: PrintSpecParseConfidence;
}): PrintSpecExtractedAreaDto {
  const minDpi = Math.max(72, Math.round(input.minDpi ?? DEFAULT_PRINT_SPEC_DPI));
  const widthInches = roundInches(input.widthInches);
  const heightInches = roundInches(input.heightInches);
  const widthCm = roundCm(widthInches * CM_PER_INCH);
  const heightCm = roundCm(heightInches * CM_PER_INCH);
  const requiredWidthPx = Math.max(1, Math.round(widthInches * minDpi));
  const requiredHeightPx = Math.max(1, Math.round(heightInches * minDpi));

  return {
    placement: input.placement,
    ...(input.label ? { label: input.label } : {}),
    widthInches,
    heightInches,
    widthCm,
    heightCm,
    requiredWidthPx,
    requiredHeightPx,
    minDpi,
    confidence: input.confidence,
  };
}

export interface ParsedTextPrintSpecHints {
  readonly dimensions?: {
    readonly widthInches: number;
    readonly heightInches: number;
    readonly source: string;
  };
  readonly placements: PrintPlacement[];
}

export function parseDimensionsAndPlacementsFromText(text: string): ParsedTextPrintSpecHints {
  const normalized = text.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ');

  const placements: PrintPlacement[] = [];
  const pushPlacement = (p: PrintPlacement) => {
    if (!placements.includes(p)) placements.push(p);
  };

  if (/\bfront\b/i.test(normalized)) pushPlacement('default');
  if (/\bback\b/i.test(normalized)) pushPlacement('back');
  if (/\bleft\s+sleeve\b|\bsleeve\s+left\b/i.test(normalized)) pushPlacement('sleeve_left');
  if (/\bright\s+sleeve\b|\bsleeve\s+right\b/i.test(normalized)) pushPlacement('sleeve_right');
  if (/\bneck\s+outer\b|\boutside\s+label\b/i.test(normalized)) pushPlacement('neck_outer');
  if (/\bneck\s+inner\b|\binside\s+label\b/i.test(normalized)) pushPlacement('neck_inner');

  let dimensions: ParsedTextPrintSpecHints['dimensions'];

  // 1. Inches pattern (e.g. "12 x 16 in", "12.0x16.0 inches")
  const inMatch = normalized.match(
    /(\d+(?:\.\d+)?)\s*(?:width\s*)?[x×]\s*(\d+(?:\.\d+)?)\s*(?:height\s*)?(?:in|inch|inches|")\b/i,
  );
  if (inMatch) {
    const w = Number(inMatch[1]);
    const h = Number(inMatch[2]);
    if (w > 0 && h > 0 && w <= 200 && h <= 200) {
      dimensions = {
        widthInches: roundInches(w),
        heightInches: roundInches(h),
        source: inMatch[0].trim(),
      };
    }
  }

  // 2. Centimeters pattern (e.g. "30.5 x 40.6 cm", "30.5 width x 40.6 height centimeters")
  if (!dimensions) {
    const cmMatch = normalized.match(
      /(\d+(?:\.\d+)?)\s*(?:width\s*)?[x×]\s*(\d+(?:\.\d+)?)\s*(?:height\s*)?(?:cm|centimeter|centimeters)\b/i,
    );
    if (cmMatch) {
      const wCm = Number(cmMatch[1]);
      const hCm = Number(cmMatch[2]);
      if (wCm > 0 && hCm > 0 && wCm <= 500 && hCm <= 500) {
        dimensions = {
          widthInches: roundInches(wCm / CM_PER_INCH),
          heightInches: roundInches(hCm / CM_PER_INCH),
          source: cmMatch[0].trim(),
        };
      }
    }
  }

  // 3. Millimeters pattern (e.g. "305 x 406 mm")
  if (!dimensions) {
    const mmMatch = normalized.match(
      /(\d+(?:\.\d+)?)\s*(?:width\s*)?[x×]\s*(\d+(?:\.\d+)?)\s*(?:height\s*)?(?:mm|millimeter|millimeters)\b/i,
    );
    if (mmMatch) {
      const wMm = Number(mmMatch[1]);
      const hMm = Number(mmMatch[2]);
      if (wMm > 0 && hMm > 0 && wMm <= 5000 && hMm <= 5000) {
        dimensions = {
          widthInches: roundInches(wMm / (CM_PER_INCH * 10)),
          heightInches: roundInches(hMm / (CM_PER_INCH * 10)),
          source: mmMatch[0].trim(),
        };
      }
    }
  }

  return {
    ...(dimensions ? { dimensions } : {}),
    placements,
  };
}

export interface CalibrationGridDimensionsResult {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly dpi: number;
  readonly withinLimits: boolean;
}

/**
 * Computes 300+ DPI calibration grid pixel dimensions and enforces memory guardrail bounds.
 */
export function computeCalibrationGridDimensions(
  widthInches: number,
  heightInches: number,
  minDpi: number = DEFAULT_PRINT_SPEC_DPI,
): CalibrationGridDimensionsResult {
  const dpi = Math.max(DEFAULT_PRINT_SPEC_DPI, Math.round(minDpi));
  const widthPx = Math.max(1, Math.ceil(widthInches * dpi));
  const heightPx = Math.max(1, Math.ceil(heightInches * dpi));
  const withinLimits =
    Number.isFinite(widthPx) &&
    Number.isFinite(heightPx) &&
    widthPx <= MAX_CALIBRATION_GRID_SIDE_PX &&
    heightPx <= MAX_CALIBRATION_GRID_SIDE_PX &&
    widthPx * heightPx <= MAX_CALIBRATION_GRID_TOTAL_PIXELS;

  return { widthPx, heightPx, dpi, withinLimits };
}

export interface SuggestPrintSpecsQuery {
  readonly category?: BlankCategory | null;
  readonly manufacturer?: string | null;
  readonly manufacturerSku?: string | null;
  readonly catalogUid?: string | null;
  readonly blankFamilyKey?: string | null;
  readonly placement?: PrintPlacement | null;
  readonly widthInches?: number | null;
  readonly heightInches?: number | null;
  readonly limit?: number | null;
}

const CONFIDENCE_RANK: Readonly<Record<PrintSpecMatchConfidence, number>> = {
  EXACT_MANUFACTURER_SKU: 0,
  SAME_FAMILY: 1,
  EQUIVALENT_CATEGORY_DIMENSIONS: 2,
};

function normalizedFamilyStem(key: string): string {
  const collapsed = key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const tokens = collapsed.split('-').filter(Boolean);
  return tokens.length >= 2 ? tokens.slice(0, 3).join('-') : collapsed;
}

/**
 * Ranks reusable PrintSpecDocuments by exact manufacturer SKU, blank family, and equivalent category dimensions.
 */
export function rankPrintSpecSuggestions(
  documents: readonly PrintSpecDocumentDto[],
  query: SuggestPrintSpecsQuery,
): PrintSpecSuggestionDto[] {
  const qMfr = normalizeBlankManufacturerToken(query.manufacturer);
  const qSku = normalizeBlankManufacturerToken(query.manufacturerSku);
  const qFamily = query.blankFamilyKey?.trim().toLowerCase() || null;
  const qCatalog = query.catalogUid?.trim().toLowerCase() || null;
  const qWidth =
    typeof query.widthInches === 'number' && Number.isFinite(query.widthInches) && query.widthInches > 0
      ? query.widthInches
      : null;
  const qHeight =
    typeof query.heightInches === 'number' && Number.isFinite(query.heightInches) && query.heightInches > 0
      ? query.heightInches
      : null;
  const limit = Math.max(1, Math.min(25, Math.round(query.limit ?? 10)));

  const matched: PrintSpecSuggestionDto[] = [];

  for (const doc of documents) {
    const categoryCompatible = !query.category || !doc.category || doc.category === query.category;
    const docMfr = normalizeBlankManufacturerToken(doc.manufacturer);
    const docSku = normalizeBlankManufacturerToken(doc.manufacturerSku);
    const docFamily = doc.blankFamilyKey?.trim().toLowerCase() || null;
    const docCatalog = doc.catalogUid?.trim().toLowerCase() || null;

    let matchConfidence: PrintSpecMatchConfidence | null = null;
    let matchReason = '';

    if (qMfr !== null && qSku !== null && docMfr === qMfr && docSku === qSku && categoryCompatible) {
      matchConfidence = 'EXACT_MANUFACTURER_SKU';
      matchReason = `Exact manufacturer & SKU match (${doc.manufacturer} / ${doc.manufacturerSku})`;
    } else if (
      categoryCompatible &&
      qFamily !== null &&
      docFamily !== null &&
      (docFamily === qFamily ||
        (qCatalog !== null &&
          docCatalog === qCatalog &&
          normalizedFamilyStem(docFamily) === normalizedFamilyStem(qFamily)))
    ) {
      matchConfidence = 'SAME_FAMILY';
      matchReason = `Matching blank family (${doc.blankFamilyKey ?? doc.catalogUid})`;
    } else if (
      query.category != null &&
      doc.category === query.category &&
      qWidth !== null &&
      qHeight !== null
    ) {
      const area = doc.detectedAreas.find(
        (a) =>
          (!query.placement || a.placement === query.placement) &&
          Math.abs(a.widthInches - qWidth) <= 0.5 &&
          Math.abs(a.heightInches - qHeight) <= 0.5,
      );
      if (area) {
        matchConfidence = 'EQUIVALENT_CATEGORY_DIMENSIONS';
        matchReason = `Equivalent ${query.category} dimensions (${area.widthInches}×${area.heightInches} in)`;
      }
    }

    if (matchConfidence) {
      matched.push({
        spec: doc,
        matchConfidence,
        matchReason,
      });
    }
  }

  matched.sort((a, b) => {
    const rankDiff = CONFIDENCE_RANK[a.matchConfidence] - CONFIDENCE_RANK[b.matchConfidence];
    if (rankDiff !== 0) return rankDiff;

    if (query.placement) {
      const aHasPlacement = a.spec.detectedAreas.some((area) => area.placement === query.placement) ? 1 : 0;
      const bHasPlacement = b.spec.detectedAreas.some((area) => area.placement === query.placement) ? 1 : 0;
      if (aHasPlacement !== bHasPlacement) {
        return bHasPlacement - aHasPlacement;
      }
    }

    return b.spec.createdAt.localeCompare(a.spec.createdAt);
  });

  return matched.slice(0, limit);
}

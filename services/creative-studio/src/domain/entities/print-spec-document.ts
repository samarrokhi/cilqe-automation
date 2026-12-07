import type {
  PrintPlacement,
  PrintSpecExtractedAreaDto,
  PrintSpecParseConfidence,
} from '@cilqe/generated-types';

export const MAX_PRINT_SPEC_BYTES = 25 * 1024 * 1024;
export const DEFAULT_PRINT_SPEC_DPI = 300;
export const CM_PER_INCH = 2.54;
export const PDF_POINTS_PER_INCH = 72;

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

import {
  DomainError,
  PrintCoordinates,
  err,
  evaluateUnverifiedSafeMarginPx,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  ArtworkPreflightCheckDto,
  BlankCategory,
  CatalogProductDimensionDto,
  PrintPlacement,
  PrintProfileDto,
  PrintSpecProvenance,
  ResolvePrintProfilesRequest,
} from '@cilqe/generated-types';

export const PRINT_PROFILES: readonly PrintProfileDto[] = [
  {
    id: 't-shirt-front',
    category: 't-shirt',
    placement: 'default',
    name: 'T-Shirt Front (DTG 12x16 in)',
    widthInches: 12,
    heightInches: 16,
    minDpi: 300,
    bleedMarginPx: 0,
    safeMarginPx: 150,
    requireAlpha: true,
    defaultFileType: 'default',
    source: 'CATEGORY_FALLBACK',
  },
  {
    id: 't-shirt-back',
    category: 't-shirt',
    placement: 'back',
    name: 'T-Shirt Back (DTG 12x16 in)',
    widthInches: 12,
    heightInches: 16,
    minDpi: 300,
    bleedMarginPx: 0,
    safeMarginPx: 150,
    requireAlpha: true,
    defaultFileType: 'back',
    source: 'CATEGORY_FALLBACK',
  },
  {
    id: 'hoodie-front',
    category: 'hoodie',
    placement: 'default',
    name: 'Hoodie Front (DTG 12x14 in)',
    widthInches: 12,
    heightInches: 14,
    minDpi: 300,
    bleedMarginPx: 0,
    safeMarginPx: 150,
    requireAlpha: true,
    defaultFileType: 'default',
    source: 'CATEGORY_FALLBACK',
  },
  {
    id: 'hoodie-back',
    category: 'hoodie',
    placement: 'back',
    name: 'Hoodie Back (DTG 12x16 in)',
    widthInches: 12,
    heightInches: 16,
    minDpi: 300,
    bleedMarginPx: 0,
    safeMarginPx: 150,
    requireAlpha: true,
    defaultFileType: 'back',
    source: 'CATEGORY_FALLBACK',
  },
  {
    id: 'mug-11oz-wrap',
    category: 'mug',
    placement: 'default',
    name: '11oz Ceramic Mug Wraparound (8.5x3.5 in)',
    widthInches: 8.5,
    heightInches: 3.5,
    minDpi: 300,
    bleedMarginPx: 36,
    safeMarginPx: 120,
    requireAlpha: false,
    defaultFileType: 'default',
    source: 'CATEGORY_FALLBACK',
  },
  {
    id: 'poster-12x18',
    category: 'poster',
    placement: 'default',
    name: 'Poster 12x18 in (+0.125 in Bleed)',
    widthInches: 12.25,
    heightInches: 18.25,
    minDpi: 300,
    bleedMarginPx: 38,
    safeMarginPx: 150,
    requireAlpha: false,
    defaultFileType: 'default',
    source: 'CATEGORY_FALLBACK',
  },
  {
    id: 'tote-front',
    category: 'tote',
    placement: 'default',
    name: 'Tote Bag Front (DTG 12x12 in)',
    widthInches: 12,
    heightInches: 12,
    minDpi: 300,
    bleedMarginPx: 0,
    safeMarginPx: 120,
    requireAlpha: true,
    defaultFileType: 'default',
    source: 'CATEGORY_FALLBACK',
  },
  {
    id: 'phone-case-default',
    category: 'phone-case',
    placement: 'default',
    name: 'Phone Case Full Wrap (3.5x6.5 in)',
    widthInches: 3.5,
    heightInches: 6.5,
    minDpi: 300,
    bleedMarginPx: 45,
    safeMarginPx: 90,
    requireAlpha: false,
    defaultFileType: 'default',
    source: 'CATEGORY_FALLBACK',
  },
  {
    id: 'pillow-front',
    category: 'pillow',
    placement: 'default',
    name: 'Pillow Front (16x16 in)',
    widthInches: 16,
    heightInches: 16,
    minDpi: 300,
    bleedMarginPx: 75,
    safeMarginPx: 150,
    requireAlpha: false,
    defaultFileType: 'default',
    source: 'CATEGORY_FALLBACK',
  },
];

export function listPrintProfiles(category?: BlankCategory): PrintProfileDto[] {
  if (!category) return [...PRINT_PROFILES];
  return PRINT_PROFILES.filter((p) => p.category === category);
}

export function findPrintProfile(id: string): PrintProfileDto | undefined {
  return PRINT_PROFILES.find((p) => p.id === id);
}

export function findPrintProfileByCategoryAndPlacement(
  category: BlankCategory,
  placement: PrintPlacement,
): PrintProfileDto | undefined {
  return PRINT_PROFILES.find((p) => p.category === category && p.placement === placement);
}

export interface ArtworkInspectionMeta {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly hasAlpha: boolean;
  readonly hardBorderNearEdgeWarning?: boolean | undefined;
}

export interface ArtworkPreflightOptions {
  readonly specProvenance?: PrintSpecProvenance | null | undefined;
}

export function evaluateArtworkPreflight(
  meta: ArtworkInspectionMeta,
  targetProfileId?: string,
  customProfiles?: readonly PrintProfileDto[],
  options?: ArtworkPreflightOptions,
): Result<{
  compatibleProfileIds: string[];
  preflightChecks: ArtworkPreflightCheckDto[];
}> {
  const pool = customProfiles ?? PRINT_PROFILES;
  const candidates = targetProfileId
    ? pool.filter((p) => p.id === targetProfileId)
    : pool;

  if (targetProfileId && candidates.length === 0) {
    return err(
      new DomainError('PRINT_PROFILE_NOT_FOUND', `Unknown print profile: ${targetProfileId}`),
    );
  }

  const preflightChecks: ArtworkPreflightCheckDto[] = [];
  const compatibleProfileIds: string[] = [];

  for (const profile of candidates) {
    const safeEval =
      options?.specProvenance !== undefined
        ? evaluateUnverifiedSafeMarginPx({
            baseSafeMarginPx: profile.safeMarginPx,
            widthInches: profile.widthInches,
            heightInches: profile.heightInches,
            minDpi: profile.minDpi,
            provenance: options.specProvenance,
          })
        : {
            effectiveSafeMarginPx: profile.safeMarginPx,
            unverifiedSafeMarginApplied: false,
          };

    const coords = PrintCoordinates.create({
      placeholderName: profile.defaultFileType,
      name: profile.id,
      widthInches: profile.widthInches,
      heightInches: profile.heightInches,
      minDpi: profile.minDpi,
      xOffsetPx: 0,
      yOffsetPx: 0,
      bleedMarginPx: profile.bleedMarginPx,
      safeMarginPx: safeEval.effectiveSafeMarginPx,
    });
    if (!coords.ok) {
      return err(coords.error);
    }

    const requiredWidthPx = coords.value.requiredWidthPx;
    const requiredHeightPx = coords.value.requiredHeightPx;
    const reasons: string[] = [];

    if (meta.widthPx < requiredWidthPx || meta.heightPx < requiredHeightPx) {
      reasons.push(
        `Resolution ${meta.widthPx}x${meta.heightPx}px is below 300 DPI minimum (${requiredWidthPx}x${requiredHeightPx}px).`,
      );
    }

    if (profile.requireAlpha && !meta.hasAlpha) {
      reasons.push(
        `Profile ${profile.id} requires a transparent alpha channel (DTG apparel).`,
      );
    }

    const passed = reasons.length === 0;
    if (passed) {
      compatibleProfileIds.push(profile.id);
    }
    preflightChecks.push({
      profileId: profile.id,
      passed,
      requiredWidthPx,
      requiredHeightPx,
      reasons,
      ...(safeEval.unverifiedSafeMarginApplied ? { unverifiedSafeMarginApplied: true } : {}),
      ...(meta.hardBorderNearEdgeWarning ? { hardBorderNearEdgeWarning: true } : {}),
    });
  }

  return ok({ compatibleProfileIds, preflightChecks });
}

const ISO_A_DIMENSIONS_INCHES: Readonly<Record<string, readonly [number, number]>> = {
  a0: [33.11, 46.81],
  a1: [23.39, 33.11],
  a2: [16.54, 23.39],
  a3: [11.69, 16.54],
  a4: [8.27, 11.69],
  a5: [5.83, 8.27],
  a6: [4.13, 5.83],
};

const round2 = (value: number): number => Math.round(value * 100) / 100;

function parseDimensionToInches(
  dim: CatalogProductDimensionDto,
): { inches: number; value: number; measureUnit: string } | null {
  const numeric = Number(dim.value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const unit = dim.measureUnit.trim().toLowerCase();
  if (unit === 'mm') return { inches: numeric / 25.4, value: numeric, measureUnit: 'mm' };
  if (unit === 'cm') return { inches: numeric / 2.54, value: numeric, measureUnit: 'cm' };
  if (unit === 'm') return { inches: numeric * 39.3701, value: numeric, measureUnit: 'm' };
  if (unit === 'in' || unit === 'inch' || unit === 'inches') {
    return { inches: numeric, value: numeric, measureUnit: 'in' };
  }
  if (unit === 'px') return { inches: numeric / 300, value: numeric, measureUnit: 'px' };
  return null;
}

function parseFormatTokenToInches(
  raw: string,
): { widthIn: number; heightIn: number; label: string } | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;

  const isoMatch = lower.match(/\b(a[0-6])\b/);
  if (isoMatch) {
    const dims = ISO_A_DIMENSIONS_INCHES[isoMatch[1]!];
    if (dims) {
      return { widthIn: dims[0], heightIn: dims[1], label: isoMatch[1]!.toUpperCase() };
    }
  }

  const sizeMatch = lower.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[-_\s]*(cm|mm|in)?\b/);
  if (!sizeMatch) return null;

  const w = Number(sizeMatch[1]);
  const h = Number(sizeMatch[2]);
  const unit = sizeMatch[3]?.toLowerCase();
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;

  if (unit === 'mm') {
    return { widthIn: round2(w / 25.4), heightIn: round2(h / 25.4), label: `${w}x${h} mm` };
  }
  if (unit === 'cm') {
    return { widthIn: round2(w / 2.54), heightIn: round2(h / 2.54), label: `${w}x${h} cm` };
  }
  if (unit === 'in' || (w <= 120 && h <= 120)) {
    return { widthIn: round2(w), heightIn: round2(h), label: `${w}x${h} in` };
  }
  return null;
}

function inferCategoryForResolution(request: ResolvePrintProfilesRequest): BlankCategory {
  if (request.category && request.category !== 'uncategorized') {
    return request.category;
  }

  const attrValues = request.familyAttributes ? Object.values(request.familyAttributes) : [];
  const joined = [request.catalogUid ?? '', request.familyName ?? '', ...attrValues]
    .join(' ')
    .toLowerCase();

  if (/\bmugs?\b|ceramic|porcelain|enamel|drinkware/.test(joined)) return 'mug';
  if (/t-?shirts?|\btees?\b|crewneck|v-?neck|\bpolo\b|tank-?tops?|long-?sleeves?/.test(joined)) {
    return 't-shirt';
  }
  if (/hoodies?|sweatshirts?/.test(joined)) return 'hoodie';
  if (/posters?|canvas|fine[-_\s]?art|framed|\bcards?\b|calendars?|notebooks?|stickers?/.test(joined)) {
    return 'poster';
  }
  if (/totes?|tote[-_\s]?bags?/.test(joined)) return 'tote';
  if (/phone[-_\s]?cases?|iphone|samsung/.test(joined)) return 'phone-case';
  if (/pillows?|cushions?/.test(joined)) return 'pillow';
  return 'uncategorized';
}

function detectPlacements(
  category: BlankCategory,
  familyAttributes: Record<string, string>,
  printPlacementLabel: string | null | undefined,
): PrintPlacement[] {
  const hints = [
    familyAttributes.GarmentPrint,
    familyAttributes.ColorType,
    printPlacementLabel,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(' ')
    .toLowerCase();

  const placements: PrintPlacement[] = ['default'];
  const add = (p: PrintPlacement) => {
    if (!placements.includes(p)) placements.push(p);
  };

  const hasBackCode =
    /(?:^|[\s_+,])(4-4|4-1|1-4|0-4|back)(?:$|[\s_+,])/.test(hints) || /\bback\b/.test(hints);
  const hasExplicitFrontOnly =
    /(?:^|[\s_+,])(4-0|4-0-0)(?:$|[\s_+,])/.test(hints) || /\bfront print\b/.test(hints);
  if (
    hasBackCode ||
    ((category === 't-shirt' || category === 'hoodie') && !hasExplicitFrontOnly && hints.length === 0)
  ) {
    add('back');
  }
  if (/(?:^|[\s_+,])(lslv|slv)(?:$|[\s_+,])/.test(hints) || /\bleft\s+sleeve\b/.test(hints)) {
    add('sleeve_left');
  }
  if (/(?:^|[\s_+,])(rslv|slv)(?:$|[\s_+,])/.test(hints) || /\bright\s+sleeve\b/.test(hints)) {
    add('sleeve_right');
  }
  if (/(?:^|[\s_+,])inlbl(?:$|[\s_+,])/.test(hints) || /\binner\s+label\b/.test(hints)) {
    add('neck_inner');
  }
  if (/(?:^|[\s_+,])outlbl(?:$|[\s_+,])/.test(hints) || /\bouter\s+label\b/.test(hints)) {
    add('neck_outer');
  }

  return placements;
}

function clampSafeMarginPx(widthInches: number, heightInches: number, desiredSafeMarginPx: number): number {
  const reqW = Math.ceil(widthInches * 300);
  const reqH = Math.ceil(heightInches * 300);
  const maxAllowed = Math.max(0, Math.floor(Math.min(reqW, reqH) * 0.1) - 1);
  return Math.min(desiredSafeMarginPx, maxAllowed);
}

function buildDynamicId(
  request: ResolvePrintProfilesRequest,
  category: BlankCategory,
  placement: PrintPlacement,
  widthInches: number,
  heightInches: number,
): string {
  const slugSource = request.targetId?.trim() || `${category}-${Math.round(widthInches * 10)}x${Math.round(heightInches * 10)}`;
  const slug = slugSource.replace(/[^a-z0-9-_]/gi, '').slice(0, 24) || category;
  return `dyn:${slug}:${placement}`;
}

function formatPlacementTitle(placement: PrintPlacement): string {
  switch (placement) {
    case 'default':
      return 'Front / Primary';
    case 'back':
      return 'Back';
    case 'sleeve_left':
      return 'Left Sleeve';
    case 'sleeve_right':
      return 'Right Sleeve';
    case 'neck_outer':
      return 'Outer Neck Label';
    case 'neck_inner':
      return 'Inner Neck Label';
  }
}

function formatDimValue(value: number, unit: string): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded} ${unit}`;
}

export function resolveDynamicPrintProfiles(
  request: ResolvePrintProfilesRequest,
): PrintProfileDto[] {
  const category = inferCategoryForResolution(request);
  const familyAttributes = request.familyAttributes ?? {};
  const placements = detectPlacements(category, familyAttributes, request.printPlacementLabel);

  // Collect raw dimensions per key across all variants
  type ParsedDim = { inches: number; value: number; measureUnit: string };
  const printAreaWidths: ParsedDim[] = [];
  const printAreaHeights: ParsedDim[] = [];
  const rawWidths: ParsedDim[] = [];
  const rawHeights: ParsedDim[] = [];
  const rawLengths: ParsedDim[] = [];
  const garmentWidths: ParsedDim[] = [];
  const garmentLengths: ParsedDim[] = [];
  const diameters: ParsedDim[] = [];
  const bleeds: ParsedDim[] = [];

  for (const variant of request.variants) {
    for (const dim of variant.dimensions ?? []) {
      const parsed = parseDimensionToInches(dim);
      if (!parsed) continue;
      const key = dim.key.trim().toLowerCase();
      if (/print.?area.?width|printable.?width/.test(key)) {
        printAreaWidths.push(parsed);
      } else if (/print.?area.?height|printable.?height/.test(key)) {
        printAreaHeights.push(parsed);
      } else if (key === 'garmenthalfchest') {
        garmentWidths.push(parsed);
      } else if (key === 'garmentlength') {
        garmentLengths.push(parsed);
      } else if (key === 'width' || key === 'w') {
        rawWidths.push(parsed);
      } else if (key === 'height' || key === 'h') {
        rawHeights.push(parsed);
      } else if (key === 'length') {
        rawLengths.push(parsed);
      } else if (key === 'diameter') {
        diameters.push(parsed);
      } else if (key === 'bleed') {
        bleeds.push(parsed);
      }
    }
  }

  const maxBleed =
    bleeds.length > 0
      ? bleeds.reduce((best, cur) => (cur.inches > best.inches ? cur : best))
      : null;

  // 1. Explicit PrintArea dimensions take highest precedence
  if (printAreaWidths.length > 0 && printAreaHeights.length > 0) {
    const maxW = printAreaWidths.reduce((a, b) => (b.inches > a.inches ? b : a));
    const maxH = printAreaHeights.reduce((a, b) => (b.inches > a.inches ? b : a));
    const bleedIn = maxBleed?.inches ?? 0;
    const widthInches = round2(maxW.inches + 2 * bleedIn);
    const heightInches = round2(maxH.inches + 2 * bleedIn);
    const bleedMarginPx = Math.round(bleedIn * 300);
    const requireAlpha = category === 't-shirt' || category === 'hoodie' || category === 'tote';

    return placements.map((placement) => ({
      id: buildDynamicId(request, category, placement, widthInches, heightInches),
      category,
      placement,
      name: `${formatPlacementTitle(placement)} Print Area (${widthInches}x${heightInches} in)`,
      widthInches,
      heightInches,
      minDpi: 300,
      bleedMarginPx,
      safeMarginPx: clampSafeMarginPx(widthInches, heightInches, 120),
      requireAlpha,
      defaultFileType: placement,
      source: 'DYNAMIC_VARIANT',
      derivationNote: `Derived from Gelato printable area dimensions (${formatDimValue(maxW.value, maxW.measureUnit)} x ${formatDimValue(maxH.value, maxH.measureUnit)}${maxBleed ? ` + ${formatDimValue(maxBleed.value, maxBleed.measureUnit)} bleed` : ''}).`,
    }));
  }

  // 2. Drinkware (category === 'mug' or Diameter dimension present)
  if (category === 'mug' || diameters.length > 0) {
    if (diameters.length > 0 && rawHeights.length > 0) {
      const maxDia = diameters.reduce((a, b) => (b.inches > a.inches ? b : a));
      const maxH = rawHeights.reduce((a, b) => (b.inches > a.inches ? b : a));
      const widthInches = round2(maxDia.inches * Math.PI * 0.85);
      const heightInches = round2(Math.max(2.0, maxH.inches - 7 / 25.4));
      return [
        {
          id: buildDynamicId(request, 'mug', 'default', widthInches, heightInches),
          category: 'mug',
          placement: 'default',
          name: `Mug Wraparound (${widthInches}x${heightInches} in)`,
          widthInches,
          heightInches,
          minDpi: 300,
          bleedMarginPx: 36,
          safeMarginPx: clampSafeMarginPx(widthInches, heightInches, 120),
          requireAlpha: false,
          defaultFileType: 'default',
          source: 'DYNAMIC_VARIANT',
          derivationNote: `Derived from ${formatDimValue(maxDia.value, maxDia.measureUnit)} diameter x ${formatDimValue(maxH.value, maxH.measureUnit)} height wraparound (85% circumference).`,
        },
      ];
    }

    const tokenText = [
      request.familyName ?? '',
      ...Object.values(familyAttributes),
      ...request.variants.flatMap((v) => [v.title ?? '', ...Object.values(v.options ?? {})]),
    ]
      .join(' ')
      .toLowerCase();
    if (/15-?oz/.test(tokenText)) {
      return [
        {
          id: buildDynamicId(request, 'mug', 'default', 9.0, 4.25),
          category: 'mug',
          placement: 'default',
          name: '15oz Ceramic Mug Wraparound (9x4.25 in)',
          widthInches: 9.0,
          heightInches: 4.25,
          minDpi: 300,
          bleedMarginPx: 36,
          safeMarginPx: 120,
          requireAlpha: false,
          defaultFileType: 'default',
          source: 'DYNAMIC_VARIANT',
          derivationNote: 'Derived from 15oz mug size token in selected variant attributes.',
        },
      ];
    }

    const mugFallback = findPrintProfile('mug-11oz-wrap')!;
    return [{ ...mugFallback, source: 'CATEGORY_FALLBACK', derivationNote: 'Using baseline 11oz mug wraparound fallback (no Diameter/Height variant dimensions present).' }];
  }

  // 3. DTG Apparel & Totes
  if (category === 't-shirt' || category === 'hoodie' || category === 'tote') {
    const validBodyW = (garmentWidths.length > 0 ? garmentWidths : rawWidths).filter(
      (d) => d.inches >= 4,
    );
    const validBodyH = (
      garmentLengths.length > 0
        ? garmentLengths
        : rawHeights.some((d) => d.inches >= 4)
          ? rawHeights
          : rawLengths
    ).filter((d) => d.inches >= 4);

    const minW = validBodyW.length > 0 ? validBodyW.reduce((a, b) => (b.inches < a.inches ? b : a)) : null;
    const minH = validBodyH.length > 0 ? validBodyH.reduce((a, b) => (b.inches < a.inches ? b : a)) : null;

    return placements.map((placement): PrintProfileDto => {
      if (placement === 'sleeve_left' || placement === 'sleeve_right') {
        return {
          id: buildDynamicId(request, category, placement, 4, 4),
          category,
          placement,
          name: `${formatPlacementTitle(placement)} (DTG 4x4 in)`,
          widthInches: 4,
          heightInches: 4,
          minDpi: 300,
          bleedMarginPx: 0,
          safeMarginPx: 90,
          requireAlpha: true,
          defaultFileType: placement,
          source: 'DYNAMIC_VARIANT',
          derivationNote: `Derived from Gelato placement modifier (${placement}).`,
        };
      }
      if (placement === 'neck_inner' || placement === 'neck_outer') {
        return {
          id: buildDynamicId(request, category, placement, 3, 3),
          category,
          placement,
          name: `${formatPlacementTitle(placement)} (DTG 3x3 in)`,
          widthInches: 3,
          heightInches: 3,
          minDpi: 300,
          bleedMarginPx: 0,
          safeMarginPx: 75,
          requireAlpha: true,
          defaultFileType: placement,
          source: 'DYNAMIC_VARIANT',
          derivationNote: `Derived from Gelato label placement modifier (${placement}).`,
        };
      }

      const platenMaxW = 12;
      const platenMaxH = category === 'hoodie' && placement === 'default' ? 14 : category === 'tote' ? 12 : 16;

      if (minW && minH) {
        const floorHalf = (v: number) => Math.floor(v * 2) / 2;
        const widthInches = Math.min(platenMaxW, Math.max(6, floorHalf(minW.inches * 0.76)));
        const heightInches = Math.min(platenMaxH, Math.max(8, floorHalf(minH.inches * 0.66)));
        return {
          id: buildDynamicId(request, category, placement, widthInches, heightInches),
          category,
          placement,
          name: `${humanCategoryLabel(category)} ${formatPlacementTitle(placement)} (DTG ${widthInches}x${heightInches} in)`,
          widthInches,
          heightInches,
          minDpi: 300,
          bleedMarginPx: 0,
          safeMarginPx: clampSafeMarginPx(widthInches, heightInches, 150),
          requireAlpha: true,
          defaultFileType: placement,
          source: 'DYNAMIC_VARIANT',
          derivationNote: `Derived from smallest garment variant (${formatDimValue(minW.value, minW.measureUnit)} x ${formatDimValue(minH.value, minH.measureUnit)}), capped at ${platenMaxW}x${platenMaxH} in DTG platen.`,
        };
      }

      const fallback = findPrintProfileByCategoryAndPlacement(category, placement) ?? findPrintProfile('t-shirt-front')!;
      return {
        ...fallback,
        source: 'CATEGORY_FALLBACK',
        derivationNote: `Using baseline ${category} ${placement} fallback (no garment Width/Height dimensions present).`,
      };
    });
  }

  // 4. Flat-print / cut-to-size (poster, phone-case, pillow, uncategorized)
  const bleedIn = maxBleed?.inches ?? (category === 'pillow' ? 0.25 : 0.125);
  const bleedMarginPx = Math.round(bleedIn * 300);
  const flatHeights = rawHeights.length > 0 ? rawHeights : rawLengths;

  if (rawWidths.length > 0 && flatHeights.length > 0) {
    const maxW = rawWidths.reduce((a, b) => (b.inches > a.inches ? b : a));
    const maxH = flatHeights.reduce((a, b) => (b.inches > a.inches ? b : a));
    const widthInches = round2(maxW.inches + 2 * bleedIn);
    const heightInches = round2(maxH.inches + 2 * bleedIn);

    return [
      {
        id: buildDynamicId(request, category, 'default', widthInches, heightInches),
        category,
        placement: 'default',
        name: `${humanCategoryLabel(category)} (${widthInches}x${heightInches} in incl. bleed)`,
        widthInches,
        heightInches,
        minDpi: 300,
        bleedMarginPx,
        safeMarginPx: clampSafeMarginPx(widthInches, heightInches, 150),
        requireAlpha: false,
        defaultFileType: 'default',
        source: 'DYNAMIC_VARIANT',
        derivationNote: `Derived from largest selected variant (${formatDimValue(maxW.value, maxW.measureUnit)} x ${formatDimValue(maxH.value, maxH.measureUnit)}${maxBleed ? ` + ${formatDimValue(maxBleed.value, maxBleed.measureUnit)} bleed` : ` + ${round2(bleedIn)} in bleed`}).`,
      },
    ];
  }

  // Check format tokens in variant options & family attributes
  const formatCandidates: string[] = [];
  for (const variant of request.variants) {
    for (const key of ['PaperFormat', 'UnifiedPaperFormat', 'CanvasFormat', 'FrameSize', 'Size']) {
      if (variant.options?.[key]) formatCandidates.push(variant.options[key]!);
    }
  }
  for (const key of ['PaperFormat', 'UnifiedPaperFormat', 'CanvasFormat', 'FrameSize', 'Size']) {
    if (familyAttributes[key]) formatCandidates.push(familyAttributes[key]!);
  }
  if (request.familyName) formatCandidates.push(request.familyName);

  const parsedFormats = formatCandidates
    .map(parseFormatTokenToInches)
    .filter((f): f is NonNullable<typeof f> => f !== null);

  if (parsedFormats.length > 0) {
    const largest = parsedFormats.reduce((best, cur) =>
      cur.widthIn * cur.heightIn > best.widthIn * best.heightIn ? cur : best,
    );
    const widthInches = round2(largest.widthIn + 2 * bleedIn);
    const heightInches = round2(largest.heightIn + 2 * bleedIn);

    return [
      {
        id: buildDynamicId(request, category, 'default', widthInches, heightInches),
        category,
        placement: 'default',
        name: `${humanCategoryLabel(category)} ${largest.label} (${widthInches}x${heightInches} in incl. bleed)`,
        widthInches,
        heightInches,
        minDpi: 300,
        bleedMarginPx,
        safeMarginPx: clampSafeMarginPx(widthInches, heightInches, 150),
        requireAlpha: false,
        defaultFileType: 'default',
        source: 'DYNAMIC_VARIANT',
        derivationNote: `Derived from largest variant format token "${largest.label}" + ${round2(bleedIn)} in bleed.`,
      },
    ];
  }

  const staticFallback =
    findPrintProfileByCategoryAndPlacement(category, 'default') ?? findPrintProfile('poster-12x18')!;
  return [
    {
      ...staticFallback,
      source: 'CATEGORY_FALLBACK',
      derivationNote: `Using baseline ${category} fallback (no variant dimensions or format tokens present).`,
    },
  ];
}

function humanCategoryLabel(category: BlankCategory): string {
  switch (category) {
    case 't-shirt':
      return 'T-Shirt';
    case 'hoodie':
      return 'Hoodie';
    case 'mug':
      return 'Mug';
    case 'poster':
      return 'Poster / Print';
    case 'tote':
      return 'Tote Bag';
    case 'phone-case':
      return 'Phone Case';
    case 'pillow':
      return 'Pillow';
    case 'uncategorized':
      return 'Print Product';
  }
}

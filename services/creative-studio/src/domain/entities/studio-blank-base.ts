import type {
  BlankCategory,
  BlankColorwayResolutionDto,
  BlankFamilyReadinessInputDto,
  BlankFamilyReadinessItemDto,
  BlankReadinessStatus,
  BlankTintMode,
  StudioBlankBaseDto,
  TextilePattern,
} from '@cilqe/generated-types';

const BASELINE_PATTERN_FOR_CATEGORY = (category: BlankCategory): TextilePattern =>
  category === 'mug' || category === 'poster' || category === 'phone-case' ? 'RIGID' : 'SOLID';

export const STUDIO_BLANK_BASES: readonly StudioBlankBaseDto[] = (
  [
    {
      id: 'base-t-shirt-front',
      category: 't-shirt',
      view: 'front',
      title: 'Crewneck T-Shirt — Studio Front',
      printZone: { xPx: 390, yPx: 320, widthPx: 420, heightPx: 540, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-t-shirt-back',
      category: 't-shirt',
      view: 'back',
      title: 'Crewneck T-Shirt — Studio Back',
      printZone: { xPx: 390, yPx: 290, widthPx: 420, heightPx: 540, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-hoodie-front',
      category: 'hoodie',
      view: 'front',
      title: 'Pullover Hoodie — Studio Front',
      printZone: { xPx: 410, yPx: 370, widthPx: 380, heightPx: 440, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-hoodie-back',
      category: 'hoodie',
      view: 'back',
      title: 'Pullover Hoodie — Studio Back',
      printZone: { xPx: 400, yPx: 320, widthPx: 400, heightPx: 500, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-mug-front',
      category: 'mug',
      view: 'front',
      title: '11oz Ceramic Mug — Studio Front',
      printZone: { xPx: 330, yPx: 360, widthPx: 480, heightPx: 460, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-poster-front',
      category: 'poster',
      view: 'front',
      title: 'Fine Art Poster — Studio Front',
      printZone: { xPx: 240, yPx: 120, widthPx: 720, heightPx: 960, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-tote-front',
      category: 'tote',
      view: 'front',
      title: 'Canvas Tote Bag — Studio Front',
      printZone: { xPx: 370, yPx: 440, widthPx: 460, heightPx: 460, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-phone-case-front',
      category: 'phone-case',
      view: 'front',
      title: 'Phone Case — Studio Backplate',
      printZone: { xPx: 420, yPx: 180, widthPx: 360, heightPx: 840, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-pillow-front',
      category: 'pillow',
      view: 'front',
      title: 'Throw Pillow — Studio Front',
      printZone: { xPx: 260, yPx: 260, widthPx: 680, heightPx: 680, rotationDeg: 0 },
      outputSizePx: 1200,
    },
    {
      id: 'base-uncategorized-front',
      category: 'uncategorized',
      view: 'front',
      title: 'Generic Blank — Studio Front',
      printZone: { xPx: 300, yPx: 300, widthPx: 600, heightPx: 600, rotationDeg: 0 },
      outputSizePx: 1200,
    },
  ] as const
).map(
  (b): StudioBlankBaseDto => ({
    ...b,
    blankFamilyKey: null,
    textilePattern: BASELINE_PATTERN_FOR_CATEGORY(b.category),
    colorSlug: null,
    tintMode: 'SVG',
    assetPackKeys: null,
    geometryCalibration: null,
    calibrationVersion: 1,
    isActive: true,
  }),
);

export function listStudioBlankBases(category?: BlankCategory): StudioBlankBaseDto[] {
  if (!category) return [...STUDIO_BLANK_BASES];
  return STUDIO_BLANK_BASES.filter((b) => b.category === category);
}

export function resolveStudioBlankBase(
  category: BlankCategory,
  view: string,
): StudioBlankBaseDto {
  const normalizedView = view.trim().toLowerCase() || 'front';
  const exact = STUDIO_BLANK_BASES.find(
    (b) => b.category === category && b.view === normalizedView,
  );
  if (exact) return exact;
  const fallbackCategory = STUDIO_BLANK_BASES.find((b) => b.category === category);
  if (fallbackCategory) return fallbackCategory;
  return STUDIO_BLANK_BASES[STUDIO_BLANK_BASES.length - 1]!;
}

export function normalizeColorSlug(colorName?: string, colorSlug?: string): string | undefined {
  const raw = (colorSlug ?? colorName ?? '').trim().toLowerCase();
  if (!raw) return undefined;
  const normalized = raw
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || undefined;
}

export function inferTextilePattern(input: {
  readonly category: BlankCategory;
  readonly colorName?: string;
  readonly fabricType?: string;
  readonly explicitPattern?: TextilePattern;
}): TextilePattern {
  if (input.explicitPattern) return input.explicitPattern;
  if (
    input.category === 'mug' ||
    input.category === 'poster' ||
    input.category === 'phone-case'
  ) {
    return 'RIGID';
  }

  const colorText = (input.colorName ?? '').trim();
  const fabricText = (input.fabricType ?? '').trim();
  const combined = `${colorText} ${fabricText}`.trim();

  if (
    /camo|camouflage|tie[-\s_]?dye|stripe[ds]?|raglan|ringer|color[-\s_]?block|splatter|animal/i.test(
      colorText,
    )
  ) {
    return 'PATTERNED';
  }
  if (/heather|melange|marl|tri[-\s_]?blend|sport\s?grey|ash|oatmeal/i.test(combined)) {
    return 'HEATHER';
  }
  if (/garment[-\s_]?dyed|pigment|mineral|acid[-\s_]?wash|vintage\s?wash/i.test(combined)) {
    return 'GARMENT_DYED';
  }
  return 'SOLID';
}

export interface ResolveStudioBlankInput {
  readonly category: BlankCategory;
  readonly view: string;
  readonly blankFamilyKey?: string | null;
  readonly colorName?: string;
  readonly colorSlug?: string;
  readonly fabricType?: string;
  readonly textilePattern?: TextilePattern;
}

export interface ResolvedStudioBlankResult {
  readonly base: StudioBlankBaseDto;
  readonly inferredPattern: TextilePattern;
  readonly resolvedTier: BlankTintMode;
  readonly missingPatternOverride: boolean;
}

export function resolveStudioBlankBaseFromPool(
  input: ResolveStudioBlankInput,
  calibratedBases: readonly StudioBlankBaseDto[],
): ResolvedStudioBlankResult {
  const normalizedView = input.view.trim().toLowerCase() || 'front';
  const familyKey = input.blankFamilyKey?.trim() || null;
  const slug = normalizeColorSlug(input.colorName, input.colorSlug);
  const inferredPattern = inferTextilePattern({
    category: input.category,
    ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
    ...(input.fabricType !== undefined ? { fabricType: input.fabricType } : {}),
    ...(input.textilePattern !== undefined ? { explicitPattern: input.textilePattern } : {}),
  });

  const activeFamilyBases = familyKey
    ? calibratedBases.filter(
        (b) =>
          b.isActive !== false &&
          b.blankFamilyKey === familyKey &&
          b.view.toLowerCase() === normalizedView,
      )
    : [];

  // Tier 1 (NONE): exact colorway / pattern photo matching colorSlug
  if (slug && activeFamilyBases.length > 0) {
    const exactColorBase = activeFamilyBases.find(
      (b) => b.tintMode === 'NONE' && normalizeColorSlug(undefined, b.colorSlug ?? undefined) === slug,
    );
    if (exactColorBase) {
      return {
        base: exactColorBase,
        inferredPattern,
        resolvedTier: 'NONE',
        missingPatternOverride: false,
      };
    }
  }

  // Patterned textiles MUST NOT silently fall back to solid/heather recoloring
  if (inferredPattern === 'PATTERNED') {
    const fallbackSvg = resolveStudioBlankBase(input.category, normalizedView);
    return {
      base: fallbackSvg,
      inferredPattern,
      resolvedTier: 'SVG',
      missingPatternOverride: true,
    };
  }

  // Tier 2 (RECOLOR): textile-finish base matching inferredPattern, or SOLID fallback for GARMENT_DYED
  if (activeFamilyBases.length > 0) {
    const exactPatternBase = activeFamilyBases.find(
      (b) => b.tintMode === 'RECOLOR' && b.textilePattern === inferredPattern,
    );
    if (exactPatternBase) {
      return {
        base: exactPatternBase,
        inferredPattern,
        resolvedTier: 'RECOLOR',
        missingPatternOverride: false,
      };
    }

    if (inferredPattern === 'GARMENT_DYED') {
      const solidFallback = activeFamilyBases.find(
        (b) => b.tintMode === 'RECOLOR' && b.textilePattern === 'SOLID',
      );
      if (solidFallback) {
        return {
          base: solidFallback,
          inferredPattern,
          resolvedTier: 'RECOLOR',
          missingPatternOverride: false,
        };
      }
    }
  }

  // Tier 3 (SVG): category baseline fallback
  return {
    base: resolveStudioBlankBase(input.category, normalizedView),
    inferredPattern,
    resolvedTier: 'SVG',
    missingPatternOverride: false,
  };
}

export function evaluateBlankFamilyReadiness(
  families: readonly BlankFamilyReadinessInputDto[],
  calibratedBases: readonly StudioBlankBaseDto[],
): BlankFamilyReadinessItemDto[] {
  return families.map((family) => {
    const familyBases = calibratedBases.filter(
      (b) => b.isActive !== false && b.blankFamilyKey === family.blankFamilyKey,
    );
    const calibratedViews = [...new Set(familyBases.map((b) => b.view.toLowerCase()))].sort();
    const calibratedPatterns = [
      ...new Set(
        familyBases
          .map((b) => b.textilePattern)
          .filter((p): p is TextilePattern => Boolean(p)),
      ),
    ];

    const viewsToCheck =
      family.views && family.views.length > 0 ? family.views : ['front'];
    const primaryView = viewsToCheck[0] ?? 'front';

    const colorResolutions: BlankColorwayResolutionDto[] = (family.colors ?? []).map((c) => {
      const slug = normalizeColorSlug(c.colorName, c.colorSlug);
      const resolved = resolveStudioBlankBaseFromPool(
        {
          category: family.category,
          view: primaryView,
          blankFamilyKey: family.blankFamilyKey,
          ...(c.colorName !== undefined ? { colorName: c.colorName } : {}),
          ...(slug !== undefined ? { colorSlug: slug } : {}),
          ...(c.fabricType !== undefined ? { fabricType: c.fabricType } : {}),
          ...(c.textilePattern !== undefined ? { textilePattern: c.textilePattern } : {}),
        },
        familyBases,
      );

      return {
        colorHex: c.colorHex,
        ...(c.colorName !== undefined ? { colorName: c.colorName } : {}),
        ...(slug !== undefined ? { colorSlug: slug } : {}),
        inferredPattern: resolved.inferredPattern,
        resolvedTier: resolved.resolvedTier,
        resolvedBaseId: resolved.resolvedTier === 'SVG' ? null : resolved.base.id,
        missingPatternOverride: resolved.missingPatternOverride,
      };
    });

    const missingPatternColorSlugs = [
      ...new Set(
        colorResolutions
          .filter((r) => r.missingPatternOverride)
          .map((r) => r.colorSlug || r.colorName || r.colorHex),
      ),
    ];

    let status: BlankReadinessStatus;
    if (familyBases.length === 0) {
      status = 'SVG_FALLBACK';
    } else if (colorResolutions.length > 0) {
      const allViewsCovered = viewsToCheck.every((v) =>
        calibratedViews.includes(v.toLowerCase()),
      );
      const allColorsPhotoreal = colorResolutions.every(
        (r) => !r.missingPatternOverride && r.resolvedTier !== 'SVG',
      );
      status = allViewsCovered && allColorsPhotoreal ? 'PHOTOREAL_READY' : 'PARTIAL';
    } else {
      status = calibratedViews.includes('front') ? 'PHOTOREAL_READY' : 'PARTIAL';
    }

    return {
      blankFamilyKey: family.blankFamilyKey,
      category: family.category,
      status,
      calibratedViews,
      calibratedPatterns,
      missingPatternColorSlugs,
      colorResolutions,
    };
  });
}

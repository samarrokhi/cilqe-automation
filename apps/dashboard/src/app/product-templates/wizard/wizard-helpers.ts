'use client';

import type {
  BlankCategory,
  CatalogFamilyVariantsResponseDto,
  CatalogVariantDetailDto,
  ColorwayContrastSpecDto,
  PatternSubtype,
  PrintPlacement,
  PrintSpecProvenance,
  PrintSpecRiskTier,
  ProductSizeGuideDto,
  ProductSizeGuideRowDto,
  ProductTemplatePrintZoneDto,
  SizeGuideUnit,
  TemplateVariantSnapshotDto,
  TextilePattern,
} from '@cilqe/generated-types';
import { resolveSwatchHex } from '@/components/ProductFamilyVisual';
export {
  buildPaginationPages,
  classifySupplierIdInput,
  extractPhysicalBlankKeyClient,
  formatBlankAttributeToken,
  formatSizeRangeClient,
  groupPhysicalBlankFamilies,
  isEmbroideryPrintCode,
  partitionPrintConfigs,
  stripBrandPrefixFromTitle,
  type PhysicalBlankGroup,
  type PhysicalBlankPrintOption,
  type SupplierIdInputKind,
} from '@/lib/supplier-picker-helpers';
export {
  buildSupplierSpecInquiryText,
  extractManufacturerMeta,
  formatMatchConfidenceBadge,
  formatPublishingEligibilityBadge,
} from '@/lib/print-spec-ui-helpers';
import {
  classifyTextileAppearanceClient,
  inferTextilePatternClient,
  parseContrastColorwayClient,
} from '@/lib/textile-pattern-client';

export {
  classifyTextileAppearanceClient,
  inferTextilePatternClient,
  parseContrastColorwayClient,
};

const SIZE_ORDER = [
  'XXS',
  'XS',
  'XS S',
  'S',
  'S M',
  'M',
  'M L',
  'L',
  'L XL',
  'XL',
  'XL 2XL',
  '2XL',
  'XXL',
  '2XL 3XL',
  '3XL',
  '4XL',
  '5XL',
  '6XL',
];

export const CM_PER_INCH = 2.54;

export function normalizeColorSlugClient(name?: string | null): string {
  return (name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractVariantColor(v: {
  options: Record<string, string>;
  title: string;
}): string {
  return (
    v.options.GarmentColor ??
    v.options.FrameColor ??
    v.options.Color ??
    v.title.split('/')[0]?.trim() ??
    'Default'
  );
}

export function extractVariantSize(v: {
  options: Record<string, string>;
  title: string;
}): string {
  return (
    v.options.GarmentSize ??
    v.options.MugSize ??
    v.options.UnifiedPaperFormat ??
    v.options.PaperFormat ??
    v.options.PhoneModel ??
    v.options.Size ??
    'One Size'
  );
}

export function toTemplateVariantSnapshot(
  v: CatalogVariantDetailDto,
): TemplateVariantSnapshotDto {
  return {
    externalProductUid: v.externalProductUid,
    title: v.title,
    options: { ...v.options },
    colorHex: v.colorHex,
    weightGrams: v.weightGrams,
    dimensions: v.dimensions.map((d) => ({ ...d })),
    supportedCountries: [...v.supportedCountries],
    notSupportedCountries: [...v.notSupportedCountries],
  };
}

export interface DistinctColorEntry {
  readonly name: string;
  readonly slug: string;
  readonly hex: string;
  readonly textilePattern: TextilePattern;
  readonly patternSubtype: PatternSubtype | null;
  readonly contrastSpec: ColorwayContrastSpecDto | null;
}

export function extractDistinctColors(
  variants: readonly TemplateVariantSnapshotDto[],
  category: BlankCategory,
  fabricSummary?: string | null,
  familyContext?: {
    readonly familyName?: string | null;
    readonly familyAttributes?: Readonly<Record<string, string>> | null;
  },
): DistinctColorEntry[] {
  const seen = new Map<string, DistinctColorEntry>();
  for (const v of variants) {
    const name = extractVariantColor(v);
    const slug = normalizeColorSlugClient(name) || 'default';
    if (!seen.has(slug)) {
      const classified = classifyTextileAppearanceClient({
        category,
        colorName: name,
        fabricType: fabricSummary ?? null,
        familyName: familyContext?.familyName ?? null,
        familyAttributes: familyContext?.familyAttributes ?? null,
      });
      seen.set(slug, {
        name,
        slug,
        hex: classified.contrastSpec?.bodyHex ?? resolveSwatchHex(name, v.colorHex),
        textilePattern: classified.textilePattern,
        patternSubtype: classified.patternSubtype,
        contrastSpec: classified.contrastSpec,
      });
    }
  }
  return [...seen.values()];
}

export function extractDistinctSizes(
  variants: readonly TemplateVariantSnapshotDto[],
): string[] {
  const unique = [...new Set(variants.map((v) => extractVariantSize(v).trim()).filter(Boolean))];
  return unique.sort((a, b) => {
    const na = a.replace(/[-_]+/g, ' ').trim().toUpperCase();
    const nb = b.replace(/[-_]+/g, ' ').trim().toUpperCase();
    const ia = SIZE_ORDER.indexOf(na);
    const ib = SIZE_ORDER.indexOf(nb);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, undefined, { numeric: true });
  });
}

export interface AssetChecklistSlot {
  readonly slotKey: string;
  readonly view: string;
  readonly textilePattern: TextilePattern;
  readonly tintMode: 'RECOLOR' | 'NONE';
  readonly colorSlug: string | null;
  readonly label: string;
  readonly coveredColors: readonly string[];
}

export function deriveAssetChecklistSlots(
  category: BlankCategory,
  variants: readonly TemplateVariantSnapshotDto[],
  view = 'front',
  fabricSummary?: string | null,
): AssetChecklistSlot[] {
  const colors = extractDistinctColors(variants, category, fabricSummary);
  if (colors.length === 0) {
    const fallbackPattern: TextilePattern =
      category === 'mug' || category === 'poster' || category === 'phone-case'
        ? 'RIGID'
        : 'SOLID';
    return [
      {
        slotKey: `${view}:${fallbackPattern}:RECOLOR`,
        view,
        textilePattern: fallbackPattern,
        tintMode: 'RECOLOR',
        colorSlug: null,
        label: `${fallbackPattern} Base (${view})`,
        coveredColors: [],
      },
    ];
  }

  const recolorGroups = new Map<TextilePattern, string[]>();
  const exactSlots: AssetChecklistSlot[] = [];

  for (const c of colors) {
    if (c.textilePattern === 'PATTERNED') {
      exactSlots.push({
        slotKey: `${view}:PATTERNED:NONE:${c.slug}`,
        view,
        textilePattern: 'PATTERNED',
        tintMode: 'NONE',
        colorSlug: c.slug,
        label: `Exact Photo: ${c.name}`,
        coveredColors: [c.name],
      });
    } else {
      const list = recolorGroups.get(c.textilePattern) ?? [];
      list.push(c.name);
      recolorGroups.set(c.textilePattern, list);
    }
  }

  const slots: AssetChecklistSlot[] = [];
  for (const [pattern, coveredColors] of recolorGroups.entries()) {
    slots.push({
      slotKey: `${view}:${pattern}:RECOLOR`,
      view,
      textilePattern: pattern,
      tintMode: 'RECOLOR',
      colorSlug: null,
      label: `${pattern} Base (${coveredColors.length} color${coveredColors.length === 1 ? '' : 's'})`,
      coveredColors,
    });
  }
  return [...slots, ...exactSlots];
}

export function placementToView(placement: PrintPlacement): string {
  if (placement === 'back') return 'back';
  if (placement === 'sleeve_left') return 'sleeve_left';
  if (placement === 'sleeve_right') return 'sleeve_right';
  if (placement === 'neck_outer') return 'neck_outer';
  if (placement === 'neck_inner') return 'neck_inner';
  return 'front';
}

export function placementLabel(placement: PrintPlacement): string {
  switch (placement) {
    case 'default':
      return 'Front';
    case 'back':
      return 'Back';
    case 'sleeve_left':
      return 'Left Sleeve';
    case 'sleeve_right':
      return 'Right Sleeve';
    case 'neck_outer':
      return 'Neck Outer';
    case 'neck_inner':
      return 'Neck Inner';
  }
}

export function deriveInitialPrintZones(
  family: Pick<
    CatalogFamilyVariantsResponseDto,
    'inferredCategory' | 'printPlacementLabel' | 'familyAttributes'
  >,
): ProductTemplatePrintZoneDto[] {
  const cat = family.inferredCategory;
  const defaultDims: { w: number; h: number } =
    cat === 'hoodie'
      ? { w: 12, h: 14 }
      : cat === 'mug'
        ? { w: 8.5, h: 3.8 }
        : cat === 'poster'
          ? { w: 18, h: 24 }
          : cat === 'tote'
            ? { w: 12, h: 12 }
            : { w: 12, h: 16 };

  const zones: ProductTemplatePrintZoneDto[] = [
    {
      placement: 'default',
      view: 'front',
      widthInches: defaultDims.w,
      heightInches: defaultDims.h,
      minDpi: 300,
      printSpecId: null,
      printSpecPreviewUrl: null,
      studioBlankBaseIds: [],
    },
  ];

  const printCode = `${family.printPlacementLabel ?? ''} ${family.familyAttributes.GarmentPrint ?? ''}`;
  if (/4-4|front\s*\+\s*back|back/i.test(printCode) && cat !== 'mug' && cat !== 'poster') {
    zones.push({
      placement: 'back',
      view: 'back',
      widthInches: defaultDims.w,
      heightInches: defaultDims.h,
      minDpi: 300,
      printSpecId: null,
      printSpecPreviewUrl: null,
      studioBlankBaseIds: [],
    });
  }

  return zones;
}

export function seedSizeGuide(
  category: BlankCategory,
  columns: readonly string[],
  variants: readonly TemplateVariantSnapshotDto[],
): ProductSizeGuideDto {
  const cols = columns.length > 0 ? [...columns] : ['S', 'M', 'L', 'XL'];
  const rowLabels =
    category === 'mug'
      ? ['Height', 'Diameter']
      : category === 'poster'
        ? ['Width', 'Height']
        : category === 'tote'
          ? ['Width', 'Height', 'Strap Length']
          : ['Body Length', 'Chest Width', 'Sleeve Length'];

  // Opportunistically pre-seed values from numeric variant.dimensions if keys match
  const valuesByRowAndCol = new Map<string, Record<string, string>>();
  for (const label of rowLabels) {
    valuesByRowAndCol.set(label, {});
  }

  for (const v of variants) {
    const size = extractVariantSize(v);
    if (!cols.includes(size)) continue;
    for (const dim of v.dimensions) {
      const k = dim.key.toLowerCase();
      const num = parseFloat(dim.value);
      if (!Number.isFinite(num) || num <= 0) continue;
      for (const label of rowLabels) {
        const l = label.toLowerCase();
        if (
          (l.includes('chest') && k.includes('chest')) ||
          (l.includes('length') && !l.includes('strap') && k.includes('length')) ||
          (l.includes('width') && k.includes('width')) ||
          (l.includes('height') && k.includes('height')) ||
          (l.includes('diameter') && k.includes('diameter'))
        ) {
          const rowMap = valuesByRowAndCol.get(label)!;
          if (!rowMap[size]) {
            rowMap[size] =
              dim.measureUnit.toLowerCase() === 'in'
                ? String(Math.round(num * CM_PER_INCH * 10) / 10)
                : String(Math.round(num * 10) / 10);
          }
        }
      }
    }
  }

  const rows: ProductSizeGuideRowDto[] = rowLabels.map((label) => {
    const existing = valuesByRowAndCol.get(label) ?? {};
    const values: Record<string, string> = {};
    for (const c of cols) {
      values[c] = existing[c] ?? '';
    }
    return { label, values };
  });

  return {
    unit: 'cm',
    columns: cols,
    rows,
    diagramDataUrl: null,
    notes: null,
  };
}

export function convertSizeGuideUnit(
  guide: ProductSizeGuideDto,
  nextUnit: SizeGuideUnit,
): ProductSizeGuideDto {
  if (guide.unit === nextUnit) return guide;
  const factor = guide.unit === 'cm' && nextUnit === 'in' ? 1 / CM_PER_INCH : CM_PER_INCH;
  const rows: ProductSizeGuideRowDto[] = guide.rows.map((row) => {
    const nextValues: Record<string, string> = {};
    for (const col of guide.columns) {
      const raw = (row.values[col] ?? '').trim();
      if (!raw) {
        nextValues[col] = '';
        continue;
      }
      const num = Number(raw);
      if (Number.isFinite(num) && num > 0) {
        const converted =
          nextUnit === 'in'
            ? Math.round(num * factor * 100) / 100
            : Math.round(num * factor * 10) / 10;
        nextValues[col] = String(converted);
      } else {
        nextValues[col] = raw;
      }
    }
    return { label: row.label, values: nextValues };
  });

  return {
    ...guide,
    unit: nextUnit,
    rows,
  };
}

export function parseDelimitedSizeGuide(
  rawText: string,
  fallbackColumns: readonly string[],
): { columns: string[]; rows: ProductSizeGuideRowDto[] } | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 1) return null;

  const splitLine = (line: string): string[] => {
    if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
    if (line.includes(',')) return line.split(',').map((c) => c.trim());
    return line.split(/\s{2,}|\|/).map((c) => c.trim());
  };

  const firstCells = splitLine(lines[0]!);
  if (firstCells.length < 2) return null;

  const hasHeader =
    lines.length >= 2 &&
    (/size|measurement|dimension/i.test(firstCells[0] ?? '') ||
      firstCells.slice(1).every((c) => Number.isNaN(Number(c))));

  const columns = hasHeader
    ? firstCells.slice(1).filter(Boolean)
    : [...fallbackColumns];
  const dataLines = hasHeader ? lines.slice(1) : lines;

  if (columns.length === 0 || dataLines.length === 0) return null;

  const rows: ProductSizeGuideRowDto[] = [];
  for (const line of dataLines) {
    const cells = splitLine(line);
    const label = cells[0]?.trim();
    if (!label) continue;
    const values: Record<string, string> = {};
    columns.forEach((col, i) => {
      values[col] = cells[i + 1]?.trim() ?? '';
    });
    rows.push({ label, values });
  }

  return rows.length > 0 ? { columns, rows } : null;
}

export function slugifyClient(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function formatPrintSpecRiskTierBadge(tier: PrintSpecRiskTier): {
  label: string;
  className: string;
} {
  switch (tier) {
    case 'TIER_3_STRUCTURAL':
      return {
        label: 'Tier 3 · Structural',
        className:
          'border-rose-600/45 bg-rose-500/15 text-rose-950 dark:border-rose-500/40 dark:text-rose-200',
      };
    case 'TIER_2_GEOMETRY':
      return {
        label: 'Tier 2 · Geometry',
        className:
          'border-amber-600/45 bg-amber-500/15 text-amber-950 dark:border-amber-500/40 dark:text-amber-200',
      };
    case 'TIER_1_PLATEN':
    default:
      return {
        label: 'Tier 1 · Platen',
        className: 'border-border bg-muted text-foreground',
      };
  }
}

export function formatPrintSpecProvenanceBadge(provenance: PrintSpecProvenance): {
  label: string;
  className: string;
} {
  switch (provenance) {
    case 'SUPPLIER_GUIDE':
      return {
        label: 'Supplier Guide',
        className:
          'border-emerald-600/45 bg-emerald-500/15 text-emerald-950 dark:border-emerald-500/40 dark:text-emerald-200',
      };
    case 'SAMPLE_VERIFIED':
      return {
        label: 'Sample Verified',
        className:
          'border-emerald-600/45 bg-emerald-500/15 text-emerald-950 dark:border-emerald-500/40 dark:text-emerald-200',
      };
    case 'MANUFACTURER_SKU_INHERITED':
      return {
        label: 'SKU Inherited',
        className:
          'border-sky-600/45 bg-sky-500/15 text-sky-950 dark:border-sky-500/40 dark:text-sky-200',
      };
    case 'VISUAL_CALIBRATED':
      return {
        label: 'Visual Calibrated',
        className:
          'border-cyan-600/45 bg-cyan-500/15 text-cyan-950 dark:border-cyan-500/40 dark:text-cyan-200',
      };
    case 'DYNAMIC_DIMENSIONS':
      return {
        label: 'Dynamic Dims',
        className:
          'border-sky-600/45 bg-sky-500/15 text-sky-950 dark:border-sky-500/40 dark:text-sky-200',
      };
    case 'CATEGORY_FALLBACK':
      return {
        label: 'Category Fallback',
        className:
          'border-amber-600/45 bg-amber-500/15 text-amber-950 dark:border-amber-500/40 dark:text-amber-200',
      };
    case 'MANUAL_ESTIMATE':
    default:
      return {
        label: 'Manual Estimate',
        className:
          'border-amber-600/45 bg-amber-500/15 text-amber-950 dark:border-amber-500/40 dark:text-amber-200',
      };
  }
}

import type {
  BlankCategory,
  CatalogPrintConfigOptionDto,
  CatalogSearchFamilyPreviewDto,
} from '@cilqe/generated-types';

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

export type SupplierIdInputKind =
  | 'GELATO_PRODUCT_UID'
  | 'GELATO_TEMPLATE_UUID'
  | 'GELATO_URL'
  | 'MANUFACTURER_SKU'
  | 'TEXT';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GELATO_UID_RE = /^[a-z0-9-]+(?:_[a-z0-9-]+){3,}$/i;
const MANUFACTURER_SKU_RE = /^(?=.*\d)[a-z0-9]{2,12}$/i;

/**
 * Classifies user-pasted input in Step 1 so we can route to direct product UID
 * resolution, manufacturer SKU filtering, or legacy template UUID guidance.
 */
export function classifySupplierIdInput(raw: string): SupplierIdInputKind {
  const trimmed = raw.trim();
  if (!trimmed) return 'TEXT';
  if (/^https?:\/\/(www\.)?gelato\.com\//i.test(trimmed)) {
    return 'GELATO_URL';
  }
  if (UUID_RE.test(trimmed)) {
    return 'GELATO_TEMPLATE_UUID';
  }
  if (!/\s/.test(trimmed) && GELATO_UID_RE.test(trimmed) && trimmed.includes('_')) {
    return 'GELATO_PRODUCT_UID';
  }
  if (!/\s/.test(trimmed) && MANUFACTURER_SKU_RE.test(trimmed)) {
    return 'MANUFACTURER_SKU';
  }
  return 'TEXT';
}

export function isEmbroideryPrintCode(
  code?: string | null,
  label?: string | null,
): boolean {
  const joined = `${code ?? ''} ${label ?? ''}`.toLowerCase();
  return /\bemb\b|_emb|embroidery|chst[a-z]*\b/.test(joined);
}

export interface PhysicalBlankPrintOption {
  readonly familyKey: string;
  readonly printCode: string | null;
  readonly label: string;
  readonly isEmbroidery: boolean;
  readonly variantCount: number;
  readonly family: CatalogSearchFamilyPreviewDto;
}

export interface PhysicalBlankGroup {
  readonly groupKey: string;
  readonly title: string;
  readonly catalogUid: string;
  readonly inferredCategory: BlankCategory;
  readonly brandLabel: string | null;
  readonly skuLabel: string | null;
  readonly cutLabel: string | null;
  readonly qualityLabel: string | null;
  readonly isUnbranded: boolean;
  readonly fabricSummary: string | null;
  readonly colorSwatches: readonly string[];
  readonly sizeRangeLabel: string | null;
  readonly primaryFamily: CatalogSearchFamilyPreviewDto;
  readonly printOptions: readonly PhysicalBlankPrintOption[];
}

export function formatBlankAttributeToken(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'none' || trimmed.toLowerCase() === 'null') {
    return null;
  }
  return trimmed
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

function printOptionRank(opt: PhysicalBlankPrintOption): number {
  const code = (opt.printCode ?? '').trim().toLowerCase();
  if (!opt.isEmbroidery) {
    if (code === '4-0' || code === '4-0-0' || code === '1-0') return 0;
    if (code === '4-4' || code === '4-1' || code === '1-4') return 1;
    if (code === '0-4' || code === '0-1') return 2;
    return 3;
  }
  return 10;
}

export function stripBrandPrefixFromTitle(title: string, brand: string | null): string {
  if (!brand) return title;
  const prefix = `${brand} · `;
  return title.startsWith(prefix) ? title.slice(prefix.length) : title;
}

export function extractPhysicalBlankKeyClient(
  catalogUid: string,
  familyAttributes: Readonly<Record<string, string>>,
): string {
  const baseEntries = Object.entries(familyAttributes)
    .filter(([k]) => k !== 'GarmentPrint' && k !== 'ColorType')
    .sort(([a], [b]) => a.localeCompare(b));
  return `${catalogUid}::${JSON.stringify(baseEntries)}`;
}

export function formatSizeRangeClient(sizes: readonly string[]): string | null {
  if (sizes.length === 0) return null;
  const sorted = [...sizes].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a.replace(/[-_]+/g, ' ').trim().toUpperCase());
    const ib = SIZE_ORDER.indexOf(b.replace(/[-_]+/g, ' ').trim().toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, undefined, { numeric: true });
  });
  return sorted.length === 1 ? sorted[0]! : `${sorted[0]}–${sorted[sorted.length - 1]}`;
}

export function buildPaginationPages(
  currentPage: number,
  totalPages: number,
): Array<number | 'ellipsis'> {
  if (totalPages <= 1) return totalPages === 1 ? [1] : [];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const safePage = Math.max(1, Math.min(totalPages, currentPage));
  const pages = new Set<number>([1, totalPages]);

  if (safePage <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  } else if (safePage >= totalPages - 2) {
    pages.add(totalPages - 1);
    pages.add(totalPages - 2);
    pages.add(totalPages - 3);
  } else {
    pages.add(safePage - 1);
    pages.add(safePage);
    pages.add(safePage + 1);
  }

  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out: Array<number | 'ellipsis'> = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const p = sorted[i]!;
    if (i > 0 && p - sorted[i - 1]! > 1) {
      out.push('ellipsis');
    }
    out.push(p);
  }
  return out;
}

const PRIMARY_PRINT_CODE_ORDER = [
  '4-0',
  '4-0-0',
  '1-0',
  '4-4',
  '4-1',
  '1-4',
  '0-4',
  '0-1',
  'chstc_emb',
] as const;

export function partitionPrintConfigs(
  configs: readonly CatalogPrintConfigOptionDto[],
  _activeFamilyKey?: string,
): {
  quickOptions: CatalogPrintConfigOptionDto[];
  moreDtgOptions: CatalogPrintConfigOptionDto[];
  moreEmbroideryOptions: CatalogPrintConfigOptionDto[];
  moreOptions: CatalogPrintConfigOptionDto[];
} {
  if (configs.length <= 4) {
    return {
      quickOptions: [...configs],
      moreDtgOptions: [],
      moreEmbroideryOptions: [],
      moreOptions: [],
    };
  }

  const quickSet = new Set<string>();
  for (const primaryCode of PRIMARY_PRINT_CODE_ORDER) {
    const match = configs.find((c) => c.printCode.trim().toLowerCase() === primaryCode);
    if (match && quickSet.size < 4) {
      quickSet.add(match.familyKey);
    }
  }
  for (const c of configs) {
    if (quickSet.size >= 3) break;
    quickSet.add(c.familyKey);
  }

  const quickOptions = configs.filter((c) => quickSet.has(c.familyKey));
  const moreOptions = configs.filter((c) => !quickSet.has(c.familyKey));
  const moreDtgOptions = moreOptions.filter((c) => !c.isEmbroidery);
  const moreEmbroideryOptions = moreOptions.filter((c) => c.isEmbroidery);

  return {
    quickOptions,
    moreDtgOptions,
    moreEmbroideryOptions,
    moreOptions,
  };
}

/**
 * Deduplicates supplier catalog families that represent the exact same physical blank
 * (identical catalogUid and non-print familyAttributes) into one card with selectable
 * print-configuration options.
 */
export function groupPhysicalBlankFamilies(
  families: readonly CatalogSearchFamilyPreviewDto[],
): PhysicalBlankGroup[] {
  const buckets = new Map<
    string,
    {
      first: CatalogSearchFamilyPreviewDto;
      options: PhysicalBlankPrintOption[];
      swatches: Set<string>;
      sizes: Set<string>;
      fabricSummary: string | null;
    }
  >();

  for (const fam of families) {
    const baseEntries = Object.entries(fam.familyAttributes)
      .filter(([k]) => k !== 'GarmentPrint' && k !== 'ColorType')
      .sort(([a], [b]) => a.localeCompare(b));
    const groupKey = `${fam.catalogUid}::${JSON.stringify(baseEntries)}`;

    const printCode = fam.familyAttributes.GarmentPrint ?? fam.familyAttributes.ColorType ?? null;
    const label = fam.printPlacementLabel ?? (printCode ? printCode : 'Standard Print');
    const option: PhysicalBlankPrintOption = {
      familyKey: fam.familyKey,
      printCode,
      label,
      isEmbroidery: isEmbroideryPrintCode(printCode, label),
      variantCount: fam.variantCount,
      family: fam,
    };

    const existing = buckets.get(groupKey);
    if (!existing) {
      buckets.set(groupKey, {
        first: fam,
        options: [option],
        swatches: new Set(fam.colorSwatches),
        sizes: new Set(fam.sizeOptions),
        fabricSummary: fam.fabricSummary,
      });
    } else {
      existing.options.push(option);
      for (const hex of fam.colorSwatches) existing.swatches.add(hex);
      for (const sz of fam.sizeOptions) existing.sizes.add(sz);
      if (!existing.fabricSummary && fam.fabricSummary) {
        existing.fabricSummary = fam.fabricSummary;
      }
    }
  }

  const groups: PhysicalBlankGroup[] = [];
  for (const [groupKey, bucket] of buckets.entries()) {
    const sortedOptions = [...bucket.options].sort((a, b) => {
      const rankDiff = printOptionRank(a) - printOptionRank(b);
      if (rankDiff !== 0) return rankDiff;
      return a.label.localeCompare(b.label);
    });
    const primaryFamily = sortedOptions[0]!.family;
    const attrs = primaryFamily.familyAttributes;
    const rawBrand = attrs.ApparelManufacturer;
    const rawSku = attrs.ApparelManufacturerSKU;
    const isUnbranded =
      (!rawBrand || rawBrand.trim().toLowerCase() === 'none') &&
      (!rawSku || rawSku.trim().toLowerCase() === 'none');
    const brandLabel = formatBlankAttributeToken(rawBrand);
    const skuLabel =
      rawSku && rawSku.trim().toLowerCase() !== 'none' ? rawSku.trim().toUpperCase() : null;
    const cutLabel = formatBlankAttributeToken(attrs.GarmentCut);
    const qualityLabel = formatBlankAttributeToken(attrs.GarmentQuality);

    const sortedSizes = [...bucket.sizes].sort((a, b) => {
      const ia = SIZE_ORDER.indexOf(a.replace(/[-_]+/g, ' ').trim().toUpperCase());
      const ib = SIZE_ORDER.indexOf(b.replace(/[-_]+/g, ' ').trim().toUpperCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
    const sizeRangeLabel =
      sortedSizes.length === 0
        ? null
        : sortedSizes.length === 1
          ? sortedSizes[0]!
          : `${sortedSizes[0]}–${sortedSizes[sortedSizes.length - 1]}`;

    groups.push({
      groupKey,
      title: stripBrandPrefixFromTitle(primaryFamily.familyTitle, primaryFamily.brand),
      catalogUid: primaryFamily.catalogUid,
      inferredCategory: primaryFamily.inferredCategory,
      brandLabel,
      skuLabel,
      cutLabel,
      qualityLabel,
      isUnbranded,
      fabricSummary: bucket.fabricSummary,
      colorSwatches: [...bucket.swatches],
      sizeRangeLabel,
      primaryFamily,
      printOptions: sortedOptions,
    });
  }

  return groups;
}

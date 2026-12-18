import { computeCanonicalSha256 } from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  CatalogColorOptionDto,
  CatalogFamilyBasePriceDto,
  CatalogFamilyVariantsResponseDto,
  CatalogPrintConfigOptionDto,
  CatalogProductDimensionDto,
  CatalogSearchFamilyPreviewDto,
  CatalogSearchPreviewItemDto,
  CatalogSearchResponseDto,
  CatalogVariantDetailDto,
  CatalogVariantStatus,
  HydratedCatalogFamilySummaryDto,
  PrintPlacement,
  ProviderCatalogAttributeDto,
  ProviderCatalogAttributeValueDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
  SupplierPrintZoneDto,
} from '@cilqe/generated-types';
import { ProviderAdapterError } from '../../../domain/ports/provider-catalog.adapter.js';

export interface GelatoProductPriceEntryPayload {
  readonly productUid?: string;
  readonly country: string;
  readonly currency: string;
  readonly quantity: number;
  readonly price: number;
}

export interface NormalizedMarketPrice {
  readonly externalProductUid: string;
  readonly country: string;
  readonly currency: string;
  readonly unitCostCents: number;
}

export function inferBlankCategory(hints: readonly string[]): BlankCategory {
  const joined = hints.join(' ').toLowerCase();
  if (/\bmugs?\b|ceramic|porcelain|enamel|drinkware/.test(joined)) return 'mug';
  if (/t-?shirts?|\btees?\b|crewneck|v-?neck|\bpolo\b|tank-?tops?|long-?sleeves?/.test(joined)) {
    return 't-shirt';
  }
  if (/hoodies?|sweatshirts?/.test(joined)) return 'hoodie';
  if (/posters?|canvas|fine[-_\s]?art|framed/.test(joined)) return 'poster';
  if (/totes?|tote[-_\s]?bags?/.test(joined)) return 'tote';
  if (/phone[-_\s]?cases?|iphone|samsung/.test(joined)) return 'phone-case';
  if (/pillows?|cushions?/.test(joined)) return 'pillow';
  return 'uncategorized';
}

export function mapGelatoPricesResponse(
  externalProductUid: string,
  entries: readonly GelatoProductPriceEntryPayload[],
  expectedCountry: string,
  expectedCurrency: string,
): NormalizedMarketPrice {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new ProviderAdapterError(
      'INVALID_PROVIDER_PRICE',
      `Gelato returned empty price list for product ${externalProductUid}.`,
      false,
      422,
    );
  }

  const normalizedCountry = expectedCountry.trim().toUpperCase();
  const normalizedCurrency = expectedCurrency.trim().toUpperCase();

  const sorted = [...entries].sort((a, b) => a.quantity - b.quantity);
  const chosen = sorted.find((e) => e.quantity === 1) ?? sorted[0];
  if (!chosen || !Number.isFinite(chosen.price) || chosen.price < 0) {
    throw new ProviderAdapterError(
      'INVALID_PROVIDER_PRICE',
      `Gelato price entry invalid for product ${externalProductUid}.`,
      false,
      422,
    );
  }

  const actualCurrency = chosen.currency.trim().toUpperCase();
  if (actualCurrency !== normalizedCurrency) {
    throw new ProviderAdapterError(
      'CURRENCY_MISMATCH',
      `Expected ${normalizedCurrency} for ${externalProductUid}, received ${actualCurrency}.`,
      false,
      422,
    );
  }

  return {
    externalProductUid,
    country: normalizedCountry,
    currency: normalizedCurrency,
    unitCostCents: Math.round(chosen.price * 100),
  };
}

export interface GelatoCatalogSummaryPayload {
  readonly catalogUid: string;
  readonly title: string;
}

export interface GelatoCatalogListEnvelope {
  readonly data?: readonly GelatoCatalogSummaryPayload[];
}

export interface GelatoCatalogAttrValuePayload {
  readonly productAttributeValueUid?: string;
  readonly title?: string;
}

export interface GelatoCatalogAttributePayload {
  readonly productAttributeUid?: string;
  readonly title?: string;
  readonly values?:
    | readonly GelatoCatalogAttrValuePayload[]
    | Record<string, GelatoCatalogAttrValuePayload>;
}

export interface GelatoCatalogDetailPayload {
  readonly catalogUid: string;
  readonly title: string;
  readonly productAttributes?: readonly GelatoCatalogAttributePayload[];
}

export interface GelatoDimensionEntryPayload {
  readonly value?: string | number | null;
  readonly measureUnit?: string | null;
}

export interface GelatoRawProductPayload {
  readonly productUid: string;
  readonly attributes?: Record<string, string>;
  readonly weight?: {
    readonly value?: number | null;
    readonly measureUnit?: string | null;
  } | null;
  readonly supportedCountries?: readonly string[];
  readonly notSupportedCountries?: readonly string[];
  readonly dimensions?: Record<string, GelatoDimensionEntryPayload>;
  readonly isPrintable?: boolean | null;
  readonly isStockable?: boolean | null;
}

export interface GelatoSearchProductsResponsePayload {
  readonly products?: readonly GelatoRawProductPayload[];
  readonly hits?: {
    readonly attributeHits?: Record<string, Record<string, number>>;
  };
}

const VARIANT_AXIS_KEYS = new Set<string>([
  'GarmentColor',
  'GarmentSize',
  'MugSize',
  'UnifiedPaperFormat',
  'PaperFormat',
  'Orientation',
  'FrameColor',
  'PhoneModel',
  'Color',
  'Size',
]);

const META_ATTRIBUTE_KEYS = new Set<string>([
  'ProductStatus',
  'State',
  'ProductModel',
  'Variable',
]);

const COLOR_ATTRIBUTE_KEYS = ['GarmentColor', 'FrameColor', 'Color'] as const;
const SIZE_ATTRIBUTE_KEYS = [
  'GarmentSize',
  'MugSize',
  'UnifiedPaperFormat',
  'PaperFormat',
  'PhoneModel',
  'Size',
] as const;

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

const GELATO_PUBLIC_CATALOG_SLUGS = new Set([
  't-shirts',
  'hoodies',
  'sweatshirts',
  'mugs',
  'posters',
  'tote-bags',
  'phone-cases',
  'canvas',
  'cards',
  'calendars',
  'stickers',
  'long-sleeves',
  'tank-tops',
  'polos',
]);

function humanizeToken(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === 't-shirt' || lower === 'tshirt') return 'T-Shirt';
  if (lower === 't-shirts' || lower === 'tshirts') return 'T-Shirts';
  return raw
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^(xxs|xs|s|m|l|xl|2xl|3xl|4xl|5xl|6xl|a[0-5]|4-0|4-4)$/i.test(part)) {
        return part.toUpperCase();
      }
      if (/^\d+oz$/i.test(part)) {
        return part.toLowerCase();
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function isPlaceholderNone(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length === 0 || trimmed === 'none' || trimmed === 'null' || trimmed === '-1';
}

export function formatPrintPlacementLabel(code?: string | null): string | null {
  if (isPlaceholderNone(code)) return null;
  const raw = code!.trim().toLowerCase();
  const tokens = raw.split('_').filter(Boolean);
  if (tokens.length === 0) return null;

  const baseMap: Record<string, string> = {
    '4-0': 'Front Print',
    '0-4': 'Back Print',
    '4-4': 'Front & Back',
    '4-1': 'Front & Back',
    '1-4': 'Front & Back',
    '1-0': 'Single-Side Print',
    '0-1': 'Single-Side Print',
    '4-0-0': 'Front Print',
    fr: 'Front Print',
    bk: 'Back Print',
  };
  const zoneTokenMap: Record<string, string> = {
    chstc: 'Center Chest',
    chstl: 'Left Chest',
    chstr: 'Right Chest',
    chstlg: 'Large Chest',
    shslr: 'Right Sleeve',
    shsll: 'Left Sleeve',
    lslv: 'Left Sleeve',
    rslv: 'Right Sleeve',
    slv: 'Sleeve',
    inlbl: 'Inner Label',
    outlbl: 'Outer Label',
    bcklbl: 'Back Label',
    pocket: 'Pocket',
    hood: 'Hood',
    bk: 'Back',
    fr: 'Front',
  };

  // Handle embroidery suffix combinations cleanly (e.g., chstc_emb -> "Center Chest Embroidery")
  if (tokens.includes('emb')) {
    const zoneParts = tokens
      .filter((t) => t !== 'emb')
      .map((t) => zoneTokenMap[t] ?? baseMap[t] ?? humanizeToken(t));
    if (zoneParts.length === 0) return 'Embroidery';
    return `${zoneParts.join(' + ')} Embroidery`;
  }

  const [basePart, ...modifiers] = tokens;
  const baseLabel =
    baseMap[basePart ?? ''] ?? zoneTokenMap[basePart ?? ''] ?? humanizeToken(basePart ?? raw);
  const modLabels = modifiers
    .map((m) => zoneTokenMap[m] ?? humanizeToken(m))
    .filter(Boolean);

  return modLabels.length > 0 ? `${baseLabel} + ${modLabels.join(' + ')}` : baseLabel;
}

export function extractBrandLabel(
  familyAttributes: Record<string, string>,
): string | null {
  const brand = !isPlaceholderNone(familyAttributes.ApparelManufacturer)
    ? humanizeToken(familyAttributes.ApparelManufacturer!)
    : '';
  const sku = !isPlaceholderNone(familyAttributes.ApparelManufacturerSKU)
    ? familyAttributes.ApparelManufacturerSKU!.trim().toUpperCase()
    : '';
  const combined = [brand, sku].filter(Boolean).join(' ');
  return combined || null;
}

export function extractFabricSummary(
  rawDims?: Record<string, GelatoDimensionEntryPayload>,
  attributes?: Record<string, string>,
): string | null {
  let gsmPart = '';
  let compositionPart = '';

  if (rawDims && typeof rawDims === 'object') {
    for (const [k, entry] of Object.entries(rawDims)) {
      const lowerKey = k.toLowerCase();
      const val = entry?.value !== undefined && entry?.value !== null ? String(entry.value).trim() : '';
      if (isPlaceholderNone(val)) continue;
      if (lowerKey === 'gsm') {
        gsmPart = `${val} g/m²`;
      } else if (lowerKey === 'fabriccomposition') {
        compositionPart = val;
      }
    }
  }

  if (!compositionPart && attributes) {
    const materialParts: string[] = [];
    for (const key of ['PaperType', 'CoatingType', 'MugMaterial', 'Primaryfabrictype']) {
      const val = attributes[key];
      if (!isPlaceholderNone(val)) {
        materialParts.push(humanizeToken(val!));
      }
    }
    if (materialParts.length > 0) {
      compositionPart = materialParts.join(' · ');
    }
  }

  const combined = [gsmPart, compositionPart].filter(Boolean).join(' · ');
  return combined || null;
}

export function buildGelatoSupplierUrl(catalogUid: string): string {
  const slug = catalogUid.trim().toLowerCase();
  if (GELATO_PUBLIC_CATALOG_SLUGS.has(slug)) {
    return `https://www.gelato.com/c/${encodeURIComponent(slug)}`;
  }
  return 'https://www.gelato.com/product-catalog';
}

export function sortSizes(sizes: Iterable<string>): string[] {
  return [...new Set([...sizes].map((s) => s.trim()).filter(Boolean))].sort((a, b) => {
    const idxA = SIZE_ORDER.indexOf(a.toUpperCase());
    const idxB = SIZE_ORDER.indexOf(b.toUpperCase());
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b, undefined, { numeric: true });
  });
}

function extractColorName(attributes: Record<string, string>): string | null {
  for (const key of COLOR_ATTRIBUTE_KEYS) {
    const val = attributes[key];
    if (!isPlaceholderNone(val)) return humanizeToken(val!);
  }
  return null;
}

function extractSizeLabel(attributes: Record<string, string>): string | null {
  for (const key of SIZE_ATTRIBUTE_KEYS) {
    const val = attributes[key];
    if (!isPlaceholderNone(val)) {
      const trimmed = val!.trim();
      const normalizedCombo = trimmed.replace(/[-_]+/g, ' ').toUpperCase();
      if (SIZE_ORDER.includes(normalizedCombo) || /^a[0-5]$/i.test(trimmed)) {
        return normalizedCombo;
      }
      return /^\d+oz$/i.test(trimmed) ? trimmed.toLowerCase() : humanizeToken(trimmed);
    }
  }
  return null;
}

function mergeColorOption(
  map: Map<string, CatalogColorOptionDto>,
  name: string,
  hex: string | null,
): void {
  const key = name.trim().toLowerCase();
  if (!key) return;
  const existing = map.get(key);
  if (!existing) {
    map.set(key, { name, hex });
  } else if (!existing.hex && hex) {
    map.set(key, { name: existing.name, hex });
  }
}

export function normalizeCatalogAttrValues(
  values: GelatoCatalogAttributePayload['values'],
): ProviderCatalogAttributeValueDto[] {
  if (!values) return [];
  const entries = Array.isArray(values) ? values : Object.values(values);
  const result: ProviderCatalogAttributeValueDto[] = [];
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const valueUid = String(item.productAttributeValueUid ?? '').trim();
    if (!valueUid) continue;
    const title = String(item.title ?? valueUid).trim() || valueUid;
    result.push({ valueUid, title });
  }
  return result;
}

export function mapGelatoCatalogsResponse(
  raw: GelatoCatalogListEnvelope | readonly GelatoCatalogSummaryPayload[],
): ProviderCatalogSummaryDto[] {
  const list = Array.isArray(raw) ? raw : (raw as GelatoCatalogListEnvelope).data ?? [];
  return list
    .filter((c) => c.catalogUid && c.catalogUid.trim().length > 0)
    .map((c) => ({
      catalogUid: c.catalogUid.trim(),
      title: (c.title ?? c.catalogUid).trim(),
    }));
}

export function mapGelatoCatalogDetailResponse(
  raw: GelatoCatalogDetailPayload,
): ProviderCatalogDetailDto {
  const attributes: ProviderCatalogAttributeDto[] = (raw.productAttributes ?? [])
    .filter((a) => a.productAttributeUid && a.productAttributeUid.trim().length > 0)
    .map((a) => {
      const attributeUid = a.productAttributeUid!.trim();
      return {
        attributeUid,
        title: (a.title ?? attributeUid).trim() || attributeUid,
        values: normalizeCatalogAttrValues(a.values),
      };
    });

  return {
    catalogUid: raw.catalogUid.trim(),
    title: (raw.title ?? raw.catalogUid).trim(),
    attributes,
  };
}

export function normalizeDimensions(
  rawDims?: Record<string, GelatoDimensionEntryPayload>,
): CatalogProductDimensionDto[] {
  if (!rawDims || typeof rawDims !== 'object') return [];
  const out: CatalogProductDimensionDto[] = [];
  for (const [key, entry] of Object.entries(rawDims)) {
    if (!entry || entry.value === undefined || entry.value === null) continue;
    const valueStr = String(entry.value).trim();
    if (!valueStr || valueStr === '-1') continue;
    out.push({
      key: key.trim(),
      value: valueStr,
      measureUnit: String(entry.measureUnit ?? '-').trim() || '-',
    });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
}

export function extractColorHex(
  rawDims?: Record<string, GelatoDimensionEntryPayload>,
): string | null {
  if (!rawDims || typeof rawDims !== 'object') return null;

  const preferredKeys = ['Color HEX Code', 'Colorhexcodetmpnew', 'ColorHexCode'];
  for (const preferred of preferredKeys) {
    const matchKey = Object.keys(rawDims).find(
      (k) => k.toLowerCase() === preferred.toLowerCase(),
    );
    if (matchKey) {
      const val = String(rawDims[matchKey]?.value ?? '').trim();
      if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
        return val.toUpperCase();
      }
    }
  }
  return null;
}

export function mapProductStatus(rawStatus?: string): CatalogVariantStatus {
  const normalized = (rawStatus ?? 'activated').trim().toLowerCase();
  if (normalized === 'deactivated') return 'DEACTIVATED';
  if (normalized === 'deprecated') return 'DEPRECATED';
  if (normalized === 'discontinued') return 'DISCONTINUED';
  return 'ACTIVE';
}

export function inferCatalogUidFromProduct(
  productUid: string,
  attributes: Record<string, string>,
): string {
  const garmentCat = attributes.GarmentCategory?.trim().toLowerCase();
  if (garmentCat === 't-shirt' || garmentCat === 't-shirts') return 't-shirts';
  if (garmentCat === 'hoodie' || garmentCat === 'hoodies') return 'hoodies';
  if (garmentCat === 'sweatshirt' || garmentCat === 'sweatshirts') return 'sweatshirts';
  if (garmentCat === 'polo' || garmentCat === 'polos') return 'polos';
  if (garmentCat === 'tank-top' || garmentCat === 'tank-tops') return 'tank-tops';
  if (garmentCat === 'long-sleeve' || garmentCat === 'long-sleeves') return 'long-sleeves';
  const lowerUid = productUid.toLowerCase();
  if (lowerUid.startsWith('mug_product') || /\bmug\b/.test(lowerUid)) return 'mugs';
  if (lowerUid.startsWith('posters_') || lowerUid.includes('paperformat') || lowerUid.includes('poster')) {
    return 'posters';
  }
  if (lowerUid.includes('canvas')) return 'canvas';
  if (lowerUid.includes('tote')) return 'tote-bags';
  if (lowerUid.includes('phone')) return 'phone-cases';
  if (lowerUid.includes('calendar')) return 'calendars';
  if (lowerUid.includes('sticker')) return 'stickers';
  if (lowerUid.includes('card')) return 'cards';
  return 'raw-catalog';
}

function partitionAttributes(attributes: Record<string, string>): {
  familyAttributes: Record<string, string>;
  variantOptions: Record<string, string>;
  variantAxes: string[];
} {
  const familyAttributes: Record<string, string> = {};
  const variantOptions: Record<string, string> = {};
  const variantAxes: string[] = [];

  for (const key of Object.keys(attributes).sort()) {
    const value = String(attributes[key] ?? '').trim();
    if (!value) continue;
    if (META_ATTRIBUTE_KEYS.has(key)) continue;

    if (VARIANT_AXIS_KEYS.has(key)) {
      variantOptions[key] = value;
      variantAxes.push(key);
    } else {
      familyAttributes[key] = value;
    }
  }

  return { familyAttributes, variantOptions, variantAxes };
}

export function buildExternalFamilyKey(
  catalogUid: string,
  familyAttributes: Record<string, string>,
): string {
  const digest = computeCanonicalSha256({ catalogUid, familyAttributes }).slice(0, 12);
  return `${catalogUid}::${digest}`;
}

export function buildFamilyTitle(
  catalogUid: string,
  familyAttributes: Record<string, string>,
): string {
  const brandLabel = extractBrandLabel(familyAttributes);

  const descriptors: string[] = [];
  for (const key of [
    'GarmentQuality',
    'GarmentCut',
    'GarmentSubcategory',
    'GarmentCategory',
    'MugMaterial',
    'PaperType',
    'CoatingType',
    'SpotFinishingType',
  ]) {
    const val = familyAttributes[key];
    if (!isPlaceholderNone(val)) {
      descriptors.push(humanizeToken(val!));
    }
  }

  let body =
    descriptors.length > 0 ? descriptors.join(' ') : humanizeToken(catalogUid);

  if (catalogUid.trim().toLowerCase() === 'mugs' && !/\bmugs?\b/i.test(body)) {
    body = `${body} Mug`;
  }

  if (brandLabel) {
    return `${brandLabel} · ${body}`;
  }
  return body;
}

export function buildVariantTitle(
  variantOptions: Record<string, string>,
  fallbackUid: string,
): string {
  const parts = Object.entries(variantOptions).map(([, val]) => humanizeToken(val));
  return parts.length > 0 ? parts.join(' / ') : fallbackUid;
}

export function mapGelatoProductToVariantAndFamilyMeta(
  raw: GelatoRawProductPayload,
  explicitCatalogUid?: string,
): {
  catalogUid: string;
  externalFamilyKey: string;
  familyTitle: string;
  familyAttributes: Record<string, string>;
  variantAxes: string[];
  variant: CatalogVariantDetailDto;
} {
  const attributes = raw.attributes ?? {};
  const catalogUid =
    explicitCatalogUid?.trim() ||
    inferCatalogUidFromProduct(raw.productUid, attributes);
  const { familyAttributes, variantOptions, variantAxes } =
    partitionAttributes(attributes);
  const externalFamilyKey = buildExternalFamilyKey(catalogUid, familyAttributes);
  const familyTitle = buildFamilyTitle(catalogUid, familyAttributes);
  const variantTitle = buildVariantTitle(variantOptions, raw.productUid);
  const colorHex = extractColorHex(raw.dimensions);
  const dimensions: CatalogProductDimensionDto[] = normalizeDimensions(raw.dimensions);

  return {
    catalogUid,
    externalFamilyKey,
    familyTitle,
    familyAttributes,
    variantAxes,
    variant: {
      externalProductUid: raw.productUid.trim(),
      status: mapProductStatus(attributes.ProductStatus),
      title: variantTitle,
      options: variantOptions,
      colorHex,
      weightGrams:
        typeof raw.weight?.value === 'number' && Number.isFinite(raw.weight.value)
          ? raw.weight.value
          : null,
      dimensions,
      isPrintable: typeof raw.isPrintable === 'boolean' ? raw.isPrintable : null,
      isStockable: typeof raw.isStockable === 'boolean' ? raw.isStockable : null,
      supportedCountries: [...(raw.supportedCountries ?? [])],
      notSupportedCountries: [...(raw.notSupportedCountries ?? [])],
    },
  };
}

export function mapGelatoFamilyVariantsResponse(input: {
  catalogUid: string;
  familyKey: string;
  familyAttributes: Record<string, string>;
  products: readonly GelatoRawProductPayload[];
}): CatalogFamilyVariantsResponseDto | null {
  const variantsByUid = new Map<string, CatalogVariantDetailDto>();
  const variantAxesSet = new Set<string>();
  let resolvedFamilyAttributes = { ...input.familyAttributes };
  let resolvedFamilyTitle = buildFamilyTitle(input.catalogUid, resolvedFamilyAttributes);
  let fabricSummary: string | null = null;
  let brand: string | null = extractBrandLabel(resolvedFamilyAttributes);
  let printPlacementLabel: string | null = formatPrintPlacementLabel(
    resolvedFamilyAttributes.GarmentPrint ?? resolvedFamilyAttributes.ColorType,
  );
  let inferredCategory: BlankCategory = inferBlankCategory([
    input.catalogUid,
    resolvedFamilyTitle,
    ...Object.values(resolvedFamilyAttributes),
  ]);

  for (const product of input.products) {
    if (!product.productUid?.trim()) continue;
    const mapped = mapGelatoProductToVariantAndFamilyMeta(product, input.catalogUid);
    if (mapped.externalFamilyKey !== input.familyKey) continue;

    if (variantsByUid.size === 0) {
      resolvedFamilyAttributes = mapped.familyAttributes;
      resolvedFamilyTitle = mapped.familyTitle;
      brand = extractBrandLabel(resolvedFamilyAttributes);
      printPlacementLabel = formatPrintPlacementLabel(
        resolvedFamilyAttributes.GarmentPrint ?? resolvedFamilyAttributes.ColorType,
      );
      inferredCategory = inferBlankCategory([
        input.catalogUid,
        resolvedFamilyTitle,
        ...Object.values(resolvedFamilyAttributes),
      ]);
    }

    if (!fabricSummary) {
      fabricSummary = extractFabricSummary(product.dimensions, product.attributes);
    }
    for (const axis of mapped.variantAxes) {
      variantAxesSet.add(axis);
    }
    variantsByUid.set(mapped.variant.externalProductUid, mapped.variant);
  }

  if (variantsByUid.size === 0) {
    return null;
  }

  if (!fabricSummary) {
    fabricSummary = extractFabricSummary(undefined, resolvedFamilyAttributes);
  }

  const variants = [...variantsByUid.values()].sort((a, b) =>
    a.title.localeCompare(b.title),
  );

  return {
    provider: 'gelato',
    catalogUid: input.catalogUid,
    familyKey: input.familyKey,
    familyTitle: resolvedFamilyTitle,
    inferredCategory,
    brand,
    printPlacementLabel,
    fabricSummary,
    supplierUrl: buildGelatoSupplierUrl(input.catalogUid),
    familyAttributes: resolvedFamilyAttributes,
    variantAxes: [...variantAxesSet].sort(),
    totalVariants: variants.length,
    variants,
  };
}

export interface MutableFamilyGroup {
  readonly familyKey: string;
  readonly familyTitle: string;
  readonly catalogUid: string;
  readonly inferredCategory: BlankCategory;
  readonly brand: string | null;
  readonly printPlacementLabel: string | null;
  fabricSummary: string | null;
  readonly supplierUrl: string;
  readonly familyAttributes: Record<string, string>;
  variantCount: number;
  readonly seenProductUids: Set<string>;
  readonly colorOptionsMap: Map<string, CatalogColorOptionDto>;
  readonly sizes: Set<string>;
  readonly colorSwatches: Set<string>;
  readonly sampleProductUids: string[];
  readonly items: CatalogSearchPreviewItemDto[];
}

export function computeFilteredTotalEstimated(
  productsLength: number,
  attributeHits: Record<string, Record<string, number>>,
  activeAttributeFilters?: Record<string, string[]>,
  totalOverride?: number,
): number {
  if (totalOverride !== undefined) return totalOverride;
  const statusHits = attributeHits.ProductStatus;
  if (statusHits) {
    const requestedStatuses = activeAttributeFilters?.ProductStatus;
    if (requestedStatuses && requestedStatuses.length > 0) {
      const filteredSum = requestedStatuses.reduce(
        (sum, s) => sum + (statusHits[s] ?? 0),
        0,
      );
      return filteredSum > 0 ? filteredSum : productsLength;
    }
    return Object.values(statusHits).reduce((sum, n) => sum + n, 0);
  }
  const firstAttr = Object.values(attributeHits)[0];
  if (firstAttr) {
    return Object.values(firstAttr).reduce((sum, n) => sum + n, 0);
  }
  return productsLength;
}

export function mergeGelatoProductsIntoFamilyIndex(
  catalogUid: string,
  products: readonly GelatoRawProductPayload[],
  orderedGroups: MutableFamilyGroup[],
  groupsByKey: Map<string, MutableFamilyGroup>,
): CatalogSearchPreviewItemDto[] {
  const addedItems: CatalogSearchPreviewItemDto[] = [];

  for (const p of products) {
    if (!p.productUid?.trim()) continue;
    const mapped = mapGelatoProductToVariantAndFamilyMeta(p, catalogUid);
    const attrs = p.attributes ?? {};
    const uid = mapped.variant.externalProductUid;

    let group = groupsByKey.get(mapped.externalFamilyKey);
    if (!group) {
      group = {
        familyKey: mapped.externalFamilyKey,
        familyTitle: mapped.familyTitle,
        catalogUid: mapped.catalogUid,
        inferredCategory: inferBlankCategory([
          mapped.catalogUid,
          mapped.familyTitle,
          ...Object.values(mapped.familyAttributes),
        ]),
        brand: extractBrandLabel(mapped.familyAttributes),
        printPlacementLabel: formatPrintPlacementLabel(
          mapped.familyAttributes.GarmentPrint ?? mapped.familyAttributes.ColorType,
        ),
        fabricSummary: extractFabricSummary(p.dimensions, attrs),
        supplierUrl: buildGelatoSupplierUrl(mapped.catalogUid),
        familyAttributes: mapped.familyAttributes,
        variantCount: 0,
        seenProductUids: new Set(),
        colorOptionsMap: new Map(),
        sizes: new Set(),
        colorSwatches: new Set(),
        sampleProductUids: [],
        items: [],
      };
      groupsByKey.set(mapped.externalFamilyKey, group);
      orderedGroups.push(group);
    }

    if (group.seenProductUids.has(uid)) continue;
    group.seenProductUids.add(uid);

    const previewItem: CatalogSearchPreviewItemDto = {
      externalProductUid: uid,
      familyKey: mapped.externalFamilyKey,
      familyTitle: mapped.familyTitle,
      variantTitle: mapped.variant.title,
      attributes: { ...attrs },
      colorHex: mapped.variant.colorHex,
      weightGrams: mapped.variant.weightGrams,
      isPrintable: mapped.variant.isPrintable,
      productStatus: mapped.variant.status,
    };
    group.items.push(previewItem);
    addedItems.push(previewItem);

    if (!group.fabricSummary) {
      group.fabricSummary = extractFabricSummary(p.dimensions, attrs);
    }
    group.variantCount += 1;

    const colorName = extractColorName(attrs);
    if (colorName) {
      mergeColorOption(group.colorOptionsMap, colorName, mapped.variant.colorHex);
    }
    const sizeLabel = extractSizeLabel(attrs);
    if (sizeLabel) {
      group.sizes.add(sizeLabel);
    }
    if (mapped.variant.colorHex && group.colorSwatches.size < 12) {
      group.colorSwatches.add(mapped.variant.colorHex);
    }
    if (group.sampleProductUids.length < 5) {
      group.sampleProductUids.push(uid);
    }
  }

  return addedItems;
}

export function materializeFamilyPreview(
  group: MutableFamilyGroup,
): CatalogSearchFamilyPreviewDto {
  return {
    familyKey: group.familyKey,
    familyTitle: group.familyTitle,
    catalogUid: group.catalogUid,
    inferredCategory: group.inferredCategory,
    brand: group.brand,
    printPlacementLabel: group.printPlacementLabel,
    fabricSummary: group.fabricSummary,
    supplierUrl: group.supplierUrl,
    previewImageUrl: null,
    familyAttributes: group.familyAttributes,
    variantCount: group.variantCount,
    isExactSummary: false,
    colorOptions: [...group.colorOptionsMap.values()],
    sizeOptions: sortSizes(group.sizes),
    colorSwatches: [...group.colorSwatches],
    sampleProductUids: group.sampleProductUids,
    basePrice: null,
  };
}

export function mapGelatoSearchResponse(
  catalogUid: string,
  raw: GelatoSearchProductsResponsePayload,
  pagination: {
    limit: number;
    offset: number;
    totalOverride?: number;
    totalFamilies?: number | null;
    activeAttributeFilters?: Record<string, string[]>;
  } = {
    limit: 25,
    offset: 0,
  },
): CatalogSearchResponseDto {
  const products = raw.products ?? [];
  const attributeHits = raw.hits?.attributeHits ?? {};

  const totalEstimated = computeFilteredTotalEstimated(
    products.length,
    attributeHits,
    pagination.activeAttributeFilters,
    pagination.totalOverride,
  );

  const orderedGroups: MutableFamilyGroup[] = [];
  const groupsByKey = new Map<string, MutableFamilyGroup>();
  const items = mergeGelatoProductsIntoFamilyIndex(
    catalogUid,
    products,
    orderedGroups,
    groupsByKey,
  );
  const families = orderedGroups.map(materializeFamilyPreview);

  const limit = Math.max(1, pagination.limit);
  const offset = Math.max(0, pagination.offset);
  const hasMore = offset + items.length < totalEstimated;

  return {
    catalogUid,
    totalEstimated,
    totalFamilies: pagination.totalFamilies ?? null,
    limit,
    offset,
    hasMore,
    families,
    items,
    attributeHits,
  };
}

export function mapHydratedFamilySummary(input: {
  familyKey: string;
  familyAttributes: Record<string, string>;
  raw: GelatoSearchProductsResponsePayload;
  totalOverride?: number;
  basePrice: CatalogFamilyBasePriceDto | null;
}): HydratedCatalogFamilySummaryDto {
  const products = input.raw.products ?? [];
  const attributeHits = input.raw.hits?.attributeHits ?? {};

  const variantCount =
    input.totalOverride !== undefined
      ? input.totalOverride
      : typeof attributeHits.ProductStatus?.activated === 'number'
        ? attributeHits.ProductStatus.activated
        : products.length;

  const colorOptionsMap = new Map<string, CatalogColorOptionDto>();
  const sizes = new Set<string>();
  let fabricSummary: string | null = null;

  for (const p of products) {
    const attrs = p.attributes ?? {};
    const colorName = extractColorName(attrs);
    if (colorName) {
      mergeColorOption(colorOptionsMap, colorName, extractColorHex(p.dimensions));
    }
    const sizeLabel = extractSizeLabel(attrs);
    if (sizeLabel) {
      sizes.add(sizeLabel);
    }
    if (!fabricSummary) {
      fabricSummary = extractFabricSummary(p.dimensions, attrs);
    }
  }

  for (const colorKey of COLOR_ATTRIBUTE_KEYS) {
    const hitMap = attributeHits[colorKey];
    if (!hitMap) continue;
    for (const rawVal of Object.keys(hitMap)) {
      if (!isPlaceholderNone(rawVal)) {
        mergeColorOption(colorOptionsMap, humanizeToken(rawVal), null);
      }
    }
  }

  for (const sizeKey of SIZE_ATTRIBUTE_KEYS) {
    const hitMap = attributeHits[sizeKey];
    if (!hitMap) continue;
    for (const rawVal of Object.keys(hitMap)) {
      const formatted = extractSizeLabel({ [sizeKey]: rawVal });
      if (formatted) sizes.add(formatted);
    }
  }

  if (!fabricSummary) {
    fabricSummary = extractFabricSummary(undefined, input.familyAttributes);
  }

  return {
    familyKey: input.familyKey,
    variantCount,
    isExactSummary: true,
    colorOptions: [...colorOptionsMap.values()],
    sizeOptions: sortSizes(sizes),
    fabricSummary,
    basePrice: input.basePrice,
  };
}

const PRINT_PLACEMENT_ORDER: readonly PrintPlacement[] = [
  'default',
  'back',
  'sleeve_left',
  'sleeve_right',
  'neck_inner',
  'neck_outer',
];

const PLACEMENT_META: Record<
  PrintPlacement,
  { view: string; label: string; defaultW: number; defaultH: number }
> = {
  default: { view: 'front', label: 'Front', defaultW: 12, defaultH: 16 },
  back: { view: 'back', label: 'Back', defaultW: 12, defaultH: 16 },
  sleeve_left: { view: 'sleeve_left', label: 'Left Sleeve', defaultW: 4, defaultH: 4 },
  sleeve_right: { view: 'sleeve_right', label: 'Right Sleeve', defaultW: 4, defaultH: 4 },
  neck_inner: { view: 'neck_inner', label: 'Neck Inner', defaultW: 3, defaultH: 3 },
  neck_outer: { view: 'neck_outer', label: 'Neck Outer', defaultW: 3, defaultH: 3 },
};

export function extractPlacementsFromGelatoCode(rawCode: string): PrintPlacement[] {
  const normalized = rawCode.trim().toLowerCase();
  if (!normalized || isPlaceholderNone(normalized)) return [];

  const found = new Set<PrintPlacement>();
  const parts = normalized.split('_');
  const basePart = parts[0] ?? '';

  if (
    basePart === '4-0' ||
    basePart === '4-0-0' ||
    basePart === '1-0' ||
    basePart === '4-4' ||
    basePart === '4-1' ||
    basePart === '1-4' ||
    /\bfront\b/.test(normalized)
  ) {
    found.add('default');
  }
  if (
    basePart === '0-4' ||
    basePart === '0-1' ||
    basePart === '4-4' ||
    basePart === '4-1' ||
    basePart === '1-4' ||
    parts.includes('bk') ||
    /\bback\b/.test(normalized)
  ) {
    found.add('back');
  }
  if (
    parts.includes('lslv') ||
    parts.includes('shsll') ||
    parts.includes('slv') ||
    /\bleft[\s_-]*sleeve\b/.test(normalized)
  ) {
    found.add('sleeve_left');
  }
  if (
    parts.includes('rslv') ||
    parts.includes('shslr') ||
    parts.includes('slv') ||
    /\bright[\s_-]*sleeve\b/.test(normalized)
  ) {
    found.add('sleeve_right');
  }
  if (parts.includes('inlbl') || /\binner[\s_-]*label\b/.test(normalized)) {
    found.add('neck_inner');
  }
  if (
    parts.includes('outlbl') ||
    parts.includes('bcklbl') ||
    /\b(outer|back)[\s_-]*label\b/.test(normalized)
  ) {
    found.add('neck_outer');
  }
  if (found.size === 0) {
    found.add('default');
  }

  return [...found];
}

export function mapGelatoPrintZonesFromCodes(input: {
  catalogUid: string;
  familyAttributes: Record<string, string>;
  discoveredCodes: readonly string[];
}): SupplierPrintZoneDto[] {
  const category = inferBlankCategory([
    input.catalogUid,
    ...Object.values(input.familyAttributes),
  ]);

  const selectedCodes = [
    input.familyAttributes.GarmentPrint,
    input.familyAttributes.ColorType,
  ].filter((c): c is string => !isPlaceholderNone(c));

  const selectedPlacements = new Set<PrintPlacement>();
  for (const code of selectedCodes) {
    for (const p of extractPlacementsFromGelatoCode(code)) {
      selectedPlacements.add(p);
    }
  }
  if (selectedPlacements.size === 0) {
    selectedPlacements.add('default');
  }

  const codesByPlacement = new Map<PrintPlacement, Set<string>>();
  for (const code of [...selectedCodes, ...input.discoveredCodes]) {
    const trimmed = code.trim();
    if (!trimmed || isPlaceholderNone(trimmed)) continue;
    for (const placement of extractPlacementsFromGelatoCode(trimmed)) {
      const set = codesByPlacement.get(placement) ?? new Set<string>();
      set.add(trimmed);
      codesByPlacement.set(placement, set);
    }
  }

  // Always guarantee Front ('default') exists
  if (!codesByPlacement.has('default')) {
    codesByPlacement.set('default', new Set(selectedCodes.length > 0 ? selectedCodes : ['default']));
  }

  // For flat/rigid categories (mug, poster, phone-case, pillow), only primary surface applies
  if (
    category === 'mug' ||
    category === 'poster' ||
    category === 'phone-case' ||
    category === 'pillow'
  ) {
    const w =
      category === 'mug' ? 8.5 : category === 'poster' ? 18 : category === 'phone-case' ? 3.5 : 16;
    const h =
      category === 'mug' ? 3.8 : category === 'poster' ? 24 : category === 'phone-case' ? 6.5 : 16;
    return [
      {
        placement: 'default',
        view: 'front',
        label: 'Front',
        sourceCodes: [...(codesByPlacement.get('default') ?? ['default'])],
        includedInSelectedFamily: true,
        widthInches: w,
        heightInches: h,
        minDpi: 300,
      },
    ];
  }

  const zones: SupplierPrintZoneDto[] = [];
  for (const placement of PRINT_PLACEMENT_ORDER) {
    const codeSet = codesByPlacement.get(placement);
    if (!codeSet) continue;
    const meta = PLACEMENT_META[placement];
    const defaultH =
      category === 'hoodie' && placement === 'default'
        ? 14
        : category === 'tote' && placement === 'default'
          ? 12
          : meta.defaultH;
    const defaultW = category === 'tote' && placement === 'default' ? 12 : meta.defaultW;
    zones.push({
      placement,
      view: meta.view,
      label: meta.label,
      sourceCodes: [...codeSet].sort(),
      includedInSelectedFamily: selectedPlacements.has(placement),
      widthInches: defaultW,
      heightInches: defaultH,
      minDpi: 300,
    });
  }

  return zones;
}

export function isEmbroideryGarmentPrint(
  code?: string | null,
  label?: string | null,
): boolean {
  const joined = `${code ?? ''} ${label ?? ''}`.toLowerCase();
  return /\bemb\b|_emb|embroidery|chst[a-z]*\b/.test(joined);
}

export function rankPrintCode(code?: string | null): number {
  const normalized = (code ?? '').trim().toLowerCase();
  if (!normalized) return 5;
  if (isEmbroideryGarmentPrint(normalized)) {
    if (normalized === 'chstc_emb') return 10;
    if (normalized === 'chstl_emb') return 11;
    return 12;
  }
  if (normalized === '4-0' || normalized === '4-0-0' || normalized === '1-0') return 0;
  if (normalized === '4-4' || normalized === '4-1' || normalized === '1-4') return 1;
  if (normalized === '0-4' || normalized === '0-1') return 2;
  if (!normalized.includes('_')) return 3;
  return 4;
}

export function stripPrintAttributes(
  familyAttributes: Record<string, string>,
): Record<string, string> {
  const base: Record<string, string> = {};
  for (const key of Object.keys(familyAttributes).sort()) {
    if (key === 'GarmentPrint' || key === 'ColorType') continue;
    const val = familyAttributes[key];
    if (val !== undefined && val !== '') {
      base[key] = val;
    }
  }
  return base;
}

export function buildPhysicalBlankKey(
  catalogUid: string,
  familyAttributes: Record<string, string>,
): string {
  const baseAttrs = stripPrintAttributes(familyAttributes);
  return `${catalogUid}::${computeCanonicalSha256({ catalogUid, familyAttributes: baseAttrs }).slice(0, 12)}`;
}

export function buildPrintConfigOptions(
  catalogUid: string,
  basePhysicalAttributes: Record<string, string>,
  printCodes: readonly string[],
  printAttrKey: 'GarmentPrint' | 'ColorType' = 'GarmentPrint',
): CatalogPrintConfigOptionDto[] {
  const cleanBase = stripPrintAttributes(basePhysicalAttributes);
  const uniqueCodes = new Set<string>();
  for (const raw of printCodes) {
    const trimmed = raw.trim();
    if (trimmed && !isPlaceholderNone(trimmed)) {
      uniqueCodes.add(trimmed);
    }
  }

  const options: CatalogPrintConfigOptionDto[] = [];
  for (const code of uniqueCodes) {
    const nextAttrs = {
      ...cleanBase,
      [printAttrKey]: code,
    };
    const familyKey = buildExternalFamilyKey(catalogUid, nextAttrs);
    const label = formatPrintPlacementLabel(code) ?? humanizeToken(code);
    options.push({
      familyKey,
      printCode: code,
      label,
      isEmbroidery: isEmbroideryGarmentPrint(code, label),
      familyAttributes: nextAttrs,
    });
  }

  return options.sort((a, b) => {
    const rankDiff = rankPrintCode(a.printCode) - rankPrintCode(b.printCode);
    if (rankDiff !== 0) return rankDiff;
    return a.label.localeCompare(b.label);
  });
}

export function materializeHydratedPhysicalBlankPreviews(input: {
  catalogUid: string;
  products: readonly GelatoRawProductPayload[];
  attributeHits?: Record<string, Record<string, number>>;
  preferredPrintCode?: string;
  exactFromHits?: boolean;
}): CatalogSearchFamilyPreviewDto[] {
  const orderedGroups: MutableFamilyGroup[] = [];
  const groupsByKey = new Map<string, MutableFamilyGroup>();
  mergeGelatoProductsIntoFamilyIndex(
    input.catalogUid,
    input.products,
    orderedGroups,
    groupsByKey,
  );
  if (orderedGroups.length === 0) return [];

  const buckets = new Map<
    string,
    {
      families: MutableFamilyGroup[];
      colorOptionsMap: Map<string, CatalogColorOptionDto>;
      sizes: Set<string>;
      colorSwatches: Set<string>;
      sampleProductUids: string[];
      fabricSummary: string | null;
    }
  >();

  for (const fam of orderedGroups) {
    const physKey = buildPhysicalBlankKey(input.catalogUid, fam.familyAttributes);
    let bucket = buckets.get(physKey);
    if (!bucket) {
      bucket = {
        families: [],
        colorOptionsMap: new Map(),
        sizes: new Set(),
        colorSwatches: new Set(),
        sampleProductUids: [],
        fabricSummary: fam.fabricSummary,
      };
      buckets.set(physKey, bucket);
    }
    bucket.families.push(fam);
    for (const [, opt] of fam.colorOptionsMap.entries()) {
      mergeColorOption(bucket.colorOptionsMap, opt.name, opt.hex);
    }
    for (const sz of fam.sizes) bucket.sizes.add(sz);
    for (const hex of fam.colorSwatches) {
      if (bucket.colorSwatches.size < 12) bucket.colorSwatches.add(hex);
    }
    for (const uid of fam.sampleProductUids) {
      if (bucket.sampleProductUids.length < 5 && !bucket.sampleProductUids.includes(uid)) {
        bucket.sampleProductUids.push(uid);
      }
    }
    if (!bucket.fabricSummary && fam.fabricSummary) {
      bucket.fabricSummary = fam.fabricSummary;
    }
  }

  const hits = input.attributeHits ?? {};
  const canApplyHits = Boolean(input.exactFromHits) && buckets.size === 1;
  const preferredLower = input.preferredPrintCode?.trim().toLowerCase();

  const previews: CatalogSearchFamilyPreviewDto[] = [];
  for (const bucket of buckets.values()) {
    const sorted = [...bucket.families].sort((a, b) => {
      const codeA = (a.familyAttributes.GarmentPrint ?? a.familyAttributes.ColorType ?? '').trim();
      const codeB = (b.familyAttributes.GarmentPrint ?? b.familyAttributes.ColorType ?? '').trim();
      if (preferredLower) {
        const aPref = codeA.toLowerCase() === preferredLower ? 0 : 1;
        const bPref = codeB.toLowerCase() === preferredLower ? 0 : 1;
        if (aPref !== bPref) return aPref - bPref;
      }
      const rankDiff = rankPrintCode(codeA) - rankPrintCode(codeB);
      if (rankDiff !== 0) return rankDiff;
      return b.variantCount - a.variantCount;
    });

    const primary = materializeFamilyPreview(sorted[0]!);
    let variantCount = primary.variantCount;
    let isExactSummary = Boolean(input.exactFromHits);

    if (canApplyHits) {
      const activatedHits = hits.ProductStatus?.activated;
      if (typeof activatedHits === 'number' && activatedHits > 0) {
        variantCount = activatedHits;
      }
      for (const colorKey of COLOR_ATTRIBUTE_KEYS) {
        const hitMap = hits[colorKey];
        if (!hitMap) continue;
        for (const [rawVal, count] of Object.entries(hitMap)) {
          if (count > 0 && !isPlaceholderNone(rawVal)) {
            mergeColorOption(bucket.colorOptionsMap, humanizeToken(rawVal), null);
          }
        }
      }
      for (const sizeKey of SIZE_ATTRIBUTE_KEYS) {
        const hitMap = hits[sizeKey];
        if (!hitMap) continue;
        for (const [rawVal, count] of Object.entries(hitMap)) {
          if (count > 0) {
            const formatted = extractSizeLabel({ [sizeKey]: rawVal });
            if (formatted) bucket.sizes.add(formatted);
          }
        }
      }
      isExactSummary = true;
    }

    previews.push({
      ...primary,
      variantCount,
      isExactSummary,
      fabricSummary: bucket.fabricSummary ?? primary.fabricSummary,
      colorOptions: [...bucket.colorOptionsMap.values()],
      sizeOptions: sortSizes(bucket.sizes),
      colorSwatches: [...bucket.colorSwatches],
      sampleProductUids:
        bucket.sampleProductUids.length > 0
          ? bucket.sampleProductUids
          : primary.sampleProductUids,
    });
  }

  return previews;
}

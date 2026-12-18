import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  CatalogFamilyBasePriceDto,
  CatalogFamilyPrintZonesRequest,
  CatalogFamilyPrintZonesResponseDto,
  CatalogFamilyVariantsRequest,
  CatalogFamilyVariantsResponseDto,
  CatalogPrintConfigOptionDto,
  CatalogPrintTechnique,
  CatalogSearchFamilyPreviewDto,
  CatalogSearchRequest,
  CatalogSearchResponseDto,
  CatalogSearchSortBy,
  CatalogVariantPriceQuoteDto,
  CatalogVariantPricesRequest,
  CatalogVariantPricesResponseDto,
  HydrateCatalogFamiliesRequest,
  HydrateCatalogFamiliesResponseDto,
  HydratedCatalogFamilySummaryDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
  ResolveSupplierProductRequest,
  ResolveSupplierProductResponseDto,
} from '@cilqe/generated-types';
import { resolveProviderConfig, type ProviderMode } from '@cilqe/observability';
import {
  ProviderAdapterError,
  type ProviderCatalogAdapter,
} from '../../../domain/ports/provider-catalog.adapter.js';
import {
  buildPhysicalBlankKey,
  buildPrintConfigOptions,
  computeFilteredTotalEstimated,
  isEmbroideryGarmentPrint,
  mapGelatoCatalogDetailResponse,
  mapGelatoCatalogsResponse,
  mapGelatoFamilyVariantsResponse,
  mapGelatoPricesResponse,
  mapGelatoPrintZonesFromCodes,
  mapGelatoProductToVariantAndFamilyMeta,
  mapHydratedFamilySummary,
  materializeFamilyPreview,
  materializeHydratedPhysicalBlankPreviews,
  mergeGelatoProductsIntoFamilyIndex,
  stripPrintAttributes,
  type GelatoCatalogDetailPayload,
  type GelatoCatalogListEnvelope,
  type GelatoProductPriceEntryPayload,
  type GelatoRawProductPayload,
  type GelatoSearchProductsResponsePayload,
  type MutableFamilyGroup,
} from './gelato-catalog.mapper.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, '../../../../fixtures');
const USER_AGENT = 'cilqe-automation/0.1';
const CACHE_TTL_MS = 15 * 60 * 1000;
const CATALOG_META_TTL_MS = 30 * 60 * 1000;
const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const HYDRATE_CONCURRENCY = 4;
const UPSTREAM_SKU_BATCH_SIZE = 100;
const MAX_SCAN_WAVES_PER_PAGE = 8;
const PARALLEL_BATCH_WAVE_SIZE = 4;
const DISCOVERY_CONCURRENCY = 5;
const MAX_FAMILY_VARIANT_SKUS = 1000;
const APPAREL_SPLIT_AXES = [
  'GarmentCut',
  'GarmentSubcategory',
  'GarmentQuality',
] as const;
const LINE_SPLIT_AXES = [
  'MugMaterial',
  'PaperType',
  'CoatingType',
  'PhoneCaseType',
] as const;
const PREFERRED_EMBROIDERY_CODES = [
  'chstc_emb',
  'chstl_emb',
  'chstr_emb',
  'chstlg_emb',
] as const;

interface CacheEntry<T> {
  readonly expiresAt: number;
  readonly value: T;
}

interface PhysicalBlankIndexState {
  readonly blanks: CatalogSearchFamilyPreviewDto[];
  readonly totalSkusEstimated: number;
  readonly attributeHits: Record<string, Record<string, number>>;
}

interface FamilyIndexState {
  readonly orderedGroups: MutableFamilyGroup[];
  readonly groupsByKey: Map<string, MutableFamilyGroup>;
  nextUpstreamSkuOffset: number;
  upstreamExhausted: boolean;
  totalSkusEstimated: number;
  attributeHits: Record<string, Record<string, number>>;
}

const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MS = 350;
const MAX_RETRY_AFTER_MS = 5000;

export interface GelatoCatalogAdapterOptions {
  readonly mode?: ProviderMode;
  readonly apiKey?: string;
  readonly fetchFn?: typeof fetch;
  readonly fixturesDir?: string;
  readonly maxRetries?: number;
  readonly retryBaseDelayMs?: number;
}

export class GelatoCatalogAdapter implements ProviderCatalogAdapter {
  public readonly provider = 'gelato' as const;
  private readonly mode: ProviderMode;
  private readonly apiKey: string | undefined;
  private readonly fetchFn: typeof fetch;
  private readonly fixturesDir: string;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly catalogListCache = new Map<
    string,
    CacheEntry<ProviderCatalogSummaryDto[]>
  >();
  private readonly catalogDetailCache = new Map<
    string,
    CacheEntry<ProviderCatalogDetailDto>
  >();
  private readonly familyIndexCache = new Map<
    string,
    CacheEntry<FamilyIndexState>
  >();
  private readonly physicalBlankIndexCache = new Map<
    string,
    CacheEntry<PhysicalBlankIndexState>
  >();
  private readonly siblingPrintCodesCache = new Map<
    string,
    CacheEntry<CatalogPrintConfigOptionDto[]>
  >();
  private readonly familyIndexLocks = new Map<string, Promise<void>>();
  private readonly familySummaryCache = new Map<
    string,
    CacheEntry<Omit<HydratedCatalogFamilySummaryDto, 'basePrice'>>
  >();
  private readonly familyVariantsCache = new Map<
    string,
    CacheEntry<CatalogFamilyVariantsResponseDto>
  >();
  private readonly variantPriceQuoteCache = new Map<
    string,
    CacheEntry<CatalogVariantPriceQuoteDto | null>
  >();
  private readonly resolvedProductCache = new Map<
    string,
    CacheEntry<ResolveSupplierProductResponseDto>
  >();

  public constructor(options: GelatoCatalogAdapterOptions = {}) {
    this.mode =
      options.mode ?? resolveProviderConfig(process.env, 'CATALOG_PROVIDER_MODE').mode;
    this.apiKey = options.apiKey ?? process.env.GELATO_API_KEY;
    this.fetchFn = options.fetchFn ?? fetch;
    this.fixturesDir = options.fixturesDir ?? FIXTURES_DIR;
    this.maxRetries = Math.max(0, options.maxRetries ?? DEFAULT_MAX_RETRIES);
    this.retryBaseDelayMs = Math.max(
      0,
      options.retryBaseDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS,
    );

    if (this.mode !== 'mock' && (!this.apiKey || this.apiKey.trim().length === 0)) {
      throw new ProviderAdapterError(
        'MISSING_GELATO_API_KEY',
        `GELATO_API_KEY is required when CATALOG_PROVIDER_MODE/PROVIDER_MODE=${this.mode}.`,
        false,
      );
    }
  }

  public async listCatalogs(): Promise<ProviderCatalogSummaryDto[]> {
    const cached = this.getCached(this.catalogListCache, 'catalogs');
    if (cached) return cached;

    let result: ProviderCatalogSummaryDto[];
    if (this.mode === 'mock') {
      const raw = JSON.parse(
        await fs.readFile(path.join(this.fixturesDir, 'gelato-catalogs.json'), 'utf8'),
      ) as GelatoCatalogListEnvelope;
      result = mapGelatoCatalogsResponse(raw);
    } else {
      const payload = await this.requestJson<GelatoCatalogListEnvelope>(
        'GET',
        'https://product.gelatoapis.com/v3/catalogs',
        'catalogs',
      );
      result = mapGelatoCatalogsResponse(payload);
    }

    this.setCached(this.catalogListCache, 'catalogs', result, CATALOG_META_TTL_MS);
    return result;
  }

  public async getCatalog(catalogUid: string): Promise<ProviderCatalogDetailDto> {
    const trimmed = catalogUid.trim();
    const cached = this.getCached(this.catalogDetailCache, trimmed);
    if (cached) return cached;

    let result: ProviderCatalogDetailDto;
    if (this.mode === 'mock') {
      const file = path.join(this.fixturesDir, `gelato-catalog-${trimmed}.json`);
      let rawText: string;
      try {
        rawText = await fs.readFile(file, 'utf8');
      } catch {
        throw new ProviderAdapterError(
          'PROVIDER_CATALOG_NOT_FOUND',
          `Gelato mock catalog ${trimmed} not found.`,
          false,
          404,
        );
      }
      result = mapGelatoCatalogDetailResponse(
        JSON.parse(rawText) as GelatoCatalogDetailPayload,
      );
    } else {
      const payload = await this.requestJson<GelatoCatalogDetailPayload>(
        'GET',
        `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(trimmed)}`,
        trimmed,
      );
      result = mapGelatoCatalogDetailResponse(payload);
    }

    this.setCached(this.catalogDetailCache, trimmed, result, CATALOG_META_TTL_MS);
    return result;
  }

  public async searchCatalogProducts(
    catalogUid: string,
    query: CatalogSearchRequest,
  ): Promise<CatalogSearchResponseDto> {
    if (query.groupBy === 'physical_blank') {
      return this.searchPhysicalBlanks(catalogUid, query);
    }
    const trimmed = catalogUid.trim();
    const attributeFilters: Record<string, string[]> = {
      ...(query.attributeFilters ?? {}),
    };
    if (!attributeFilters.ProductStatus) {
      attributeFilters.ProductStatus = ['activated'];
    }
    const limit = Math.min(100, Math.max(1, query.limit ?? 12));
    const offset = Math.max(0, query.offset ?? 0);

    const sortedFilters = Object.keys(attributeFilters)
      .sort()
      .map((k) => [k, [...(attributeFilters[k] ?? [])].sort()]);
    const indexKey = JSON.stringify([trimmed, sortedFilters]);

    return this.withIndexLock(indexKey, async () => {
      let index = this.getCached(this.familyIndexCache, indexKey);
      if (!index) {
        index = {
          orderedGroups: [],
          groupsByKey: new Map(),
          nextUpstreamSkuOffset: 0,
          upstreamExhausted: false,
          totalSkusEstimated: 0,
          attributeHits: {},
        };
        this.setCached(this.familyIndexCache, indexKey, index, SEARCH_CACHE_TTL_MS);
      }

      const needed = offset + limit + 1;

      if (this.mode === 'mock') {
        if (!index.upstreamExhausted) {
          const { payload, totalFiltered } = await this.loadMockSearchPayload(
            trimmed,
            attributeFilters,
            10_000,
            0,
          );
          mergeGelatoProductsIntoFamilyIndex(
            trimmed,
            payload.products ?? [],
            index.orderedGroups,
            index.groupsByKey,
          );
          index.attributeHits = payload.hits?.attributeHits ?? {};
          index.totalSkusEstimated = computeFilteredTotalEstimated(
            totalFiltered,
            index.attributeHits,
            attributeFilters,
            totalFiltered,
          );
          index.nextUpstreamSkuOffset = totalFiltered;
          index.upstreamExhausted = true;
        }
      } else {
        let waveCount = 0;
        while (
          index.orderedGroups.length < needed &&
          !index.upstreamExhausted &&
          waveCount < MAX_SCAN_WAVES_PER_PAGE
        ) {
          const isInitialProbe = index.nextUpstreamSkuOffset === 0;
          const batchCount = isInitialProbe ? 1 : PARALLEL_BATCH_WAVE_SIZE;
          const batchOffsets = Array.from(
            { length: batchCount },
            (_, idx) => index!.nextUpstreamSkuOffset + idx * UPSTREAM_SKU_BATCH_SIZE,
          );

          const batchPayloads = await Promise.all(
            batchOffsets.map((skuOffset) =>
              this.requestJson<GelatoSearchProductsResponsePayload>(
                'POST',
                `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(trimmed)}/products:search`,
                trimmed,
                {
                  attributeFilters,
                  limit: UPSTREAM_SKU_BATCH_SIZE,
                  offset: skuOffset,
                },
              ),
            ),
          );

          for (let i = 0; i < batchPayloads.length; i += 1) {
            const payload = batchPayloads[i]!;
            const products = payload.products ?? [];
            const hits = payload.hits?.attributeHits ?? {};
            if (Object.keys(hits).length > 0) {
              index.attributeHits = hits;
            }
            index.totalSkusEstimated = computeFilteredTotalEstimated(
              index.nextUpstreamSkuOffset + products.length,
              index.attributeHits,
              attributeFilters,
            );

            mergeGelatoProductsIntoFamilyIndex(
              trimmed,
              products,
              index.orderedGroups,
              index.groupsByKey,
            );
            index.nextUpstreamSkuOffset =
              batchOffsets[i]! + products.length;

            if (
              products.length < UPSTREAM_SKU_BATCH_SIZE ||
              (index.totalSkusEstimated > 0 &&
                index.nextUpstreamSkuOffset >= index.totalSkusEstimated)
            ) {
              index.upstreamExhausted = true;
              break;
            }
          }

          waveCount += 1;
        }
      }

      const pageGroups = index.orderedGroups.slice(offset, offset + limit);
      const families = pageGroups.map(materializeFamilyPreview);
      const items = pageGroups.flatMap((g) => g.items);
      const hasMore =
        offset + families.length < index.orderedGroups.length ||
        !index.upstreamExhausted;
      const totalFamilies = index.upstreamExhausted
        ? index.orderedGroups.length
        : null;

      return {
        catalogUid: trimmed,
        totalEstimated: index.totalSkusEstimated,
        totalFamilies,
        limit,
        offset,
        hasMore,
        families,
        items,
        attributeHits: index.attributeHits,
      };
    });
  }

  private async withIndexLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    while (this.familyIndexLocks.has(key)) {
      await this.familyIndexLocks.get(key);
    }
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.familyIndexLocks.set(key, gate);
    try {
      return await fn();
    } finally {
      this.familyIndexLocks.delete(key);
      release();
    }
  }

  private async runBoundedPool<T, R>(
    items: readonly T[],
    concurrency: number,
    worker: (item: T) => Promise<R>,
  ): Promise<R[]> {
    if (items.length === 0) return [];
    const results: R[] = new Array(items.length);
    let cursor = 0;
    const workerCount = Math.min(Math.max(1, concurrency), items.length);
    const run = async () => {
      while (cursor < items.length) {
        const idx = cursor;
        cursor += 1;
        results[idx] = await worker(items[idx]!);
      }
    };
    await Promise.all(Array.from({ length: workerCount }, () => run()));
    return results;
  }

  private async searchPhysicalBlanks(
    catalogUid: string,
    query: CatalogSearchRequest,
  ): Promise<CatalogSearchResponseDto> {
    const trimmed = catalogUid.trim();
    const attributeFilters: Record<string, string[]> = {};
    for (const [k, vals] of Object.entries(query.attributeFilters ?? {})) {
      if (vals && vals.length > 0) attributeFilters[k] = vals;
    }
    if (!attributeFilters.ProductStatus) {
      attributeFilters.ProductStatus = ['activated'];
    }

    const printTechnique: CatalogPrintTechnique = query.printTechnique ?? 'all';
    const sortBy: CatalogSearchSortBy = query.sortBy ?? 'default';
    const limit = Math.min(100, Math.max(1, query.limit ?? 12));
    const offset = Math.max(0, query.offset ?? 0);

    const sortedFilters = Object.keys(attributeFilters)
      .sort()
      .map((k) => [k, [...(attributeFilters[k] ?? [])].sort()]);
    const indexKey = JSON.stringify([
      'physical_blank',
      trimmed,
      sortedFilters,
      printTechnique,
    ]);

    const index = await this.withIndexLock(indexKey, async () => {
      const cached = this.getCached(this.physicalBlankIndexCache, indexKey);
      if (cached) return cached;
      const built = await this.buildPhysicalBlankIndex(
        trimmed,
        attributeFilters,
        printTechnique,
      );
      this.setCached(this.physicalBlankIndexCache, indexKey, built, CACHE_TTL_MS);
      return built;
    });

    const filtered = this.filterAndSortPhysicalBlanks(
      index.blanks,
      query.search,
      sortBy,
    );
    const pageFamilies = filtered.slice(offset, offset + limit);

    return {
      catalogUid: trimmed,
      totalEstimated: index.totalSkusEstimated,
      totalFamilies: filtered.length,
      limit,
      offset,
      hasMore: offset + pageFamilies.length < filtered.length,
      families: pageFamilies,
      items: [],
      attributeHits: index.attributeHits,
    };
  }

  private async buildPhysicalBlankIndex(
    catalogUid: string,
    attributeFilters: Record<string, string[]>,
    printTechnique: CatalogPrintTechnique,
  ): Promise<PhysicalBlankIndexState> {
    if (this.mode === 'mock') {
      const { payload } = await this.loadMockSearchPayload(
        catalogUid,
        attributeFilters,
        10_000,
        0,
      );
      const products = (payload.products ?? []).filter((p) => {
        if (printTechnique === 'all') return true;
        const code = p.attributes?.GarmentPrint;
        if (!code) return printTechnique === 'dtg';
        return printTechnique === 'embroidery'
          ? isEmbroideryGarmentPrint(code)
          : !isEmbroideryGarmentPrint(code);
      });
      const blanks = materializeHydratedPhysicalBlankPreviews({
        catalogUid,
        products,
        exactFromHits: true,
      });
      return {
        blanks,
        totalSkusEstimated: products.length,
        attributeHits: payload.hits?.attributeHits ?? {},
      };
    }

    const probeFilters: Record<string, string[]> = { ...attributeFilters };
    let techniquePrintCodes: string[] | undefined;

    if (!probeFilters.GarmentPrint && printTechnique !== 'all') {
      const detail = await this.getCatalog(catalogUid).catch(() => null);
      const printAttr = detail?.attributes.find(
        (a) => a.attributeUid === 'GarmentPrint',
      );
      if (printAttr && printAttr.values.length > 0) {
        const matching = printAttr.values
          .filter((v) =>
            printTechnique === 'embroidery'
              ? isEmbroideryGarmentPrint(v.valueUid, v.title)
              : !isEmbroideryGarmentPrint(v.valueUid, v.title),
          )
          .map((v) => v.valueUid);
        if (matching.length === 0) {
          return { blanks: [], totalSkusEstimated: 0, attributeHits: {} };
        }
        techniquePrintCodes = matching;
        if (matching.length < printAttr.values.length) {
          probeFilters.GarmentPrint = matching;
        }
      }
    }

    const probe = await this.requestJson<GelatoSearchProductsResponsePayload>(
      'POST',
      `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(catalogUid)}/products:search`,
      catalogUid,
      {
        attributeFilters: probeFilters,
        limit: UPSTREAM_SKU_BATCH_SIZE,
        offset: 0,
      },
    );

    const probeProducts = probe.products ?? [];
    const probeHits = probe.hits?.attributeHits ?? {};
    const totalSkusEstimated = computeFilteredTotalEstimated(
      probeProducts.length,
      probeHits,
      probeFilters,
    );

    if (probeProducts.length === 0) {
      return { blanks: [], totalSkusEstimated: 0, attributeHits: probeHits };
    }

    let preferredPrintCodes: string[] | undefined;
    if (!attributeFilters.GarmentPrint) {
      const hitPrintKeys = Object.entries(probeHits.GarmentPrint ?? {})
        .filter(([, count]) => count > 0)
        .map(([code]) => code);
      if (printTechnique === 'embroidery') {
        const firstEmb = PREFERRED_EMBROIDERY_CODES.find((c) =>
          hitPrintKeys.includes(c),
        );
        preferredPrintCodes = firstEmb ? [firstEmb] : techniquePrintCodes;
      } else if (hitPrintKeys.includes('4-0')) {
        preferredPrintCodes = ['4-0'];
      }
    }

    const activeSkus = Object.entries(probeHits.ApparelManufacturerSKU ?? {})
      .filter(([sku, count]) => sku.trim().length > 0 && count > 0)
      .map(([sku]) => sku);

    const discovered: CatalogSearchFamilyPreviewDto[] = [];

    if (activeSkus.length > 0) {
      const perSku = await this.runBoundedPool(
        activeSkus,
        DISCOVERY_CONCURRENCY,
        async (sku) => {
          const skuFilters: Record<string, string[]> = {
            ...probeFilters,
            ApparelManufacturerSKU: [sku],
          };
          if (sku.toLowerCase() === 'none') {
            return this.discoverUnbrandedSkuBlanks(
              catalogUid,
              skuFilters,
              preferredPrintCodes,
            );
          }
          return this.discoverApparelBucket(
            catalogUid,
            skuFilters,
            preferredPrintCodes,
            0,
          );
        },
      );
      for (const list of perSku) discovered.push(...list);
    } else {
      const splitAxis = LINE_SPLIT_AXES.find((axis) => {
        if (probeFilters[axis]) return false;
        const vals = Object.entries(probeHits[axis] ?? {}).filter(
          ([v, c]) => v.trim().length > 0 && c > 0,
        );
        return vals.length > 1;
      });

      if (splitAxis && totalSkusEstimated > UPSTREAM_SKU_BATCH_SIZE) {
        const axisValues = Object.entries(probeHits[splitAxis] ?? {})
          .filter(([v, c]) => v.trim().length > 0 && c > 0)
          .map(([v]) => v);
        const perBucket = await this.runBoundedPool(
          axisValues,
          DISCOVERY_CONCURRENCY,
          (val) =>
            this.scanCatalogBucket(
              catalogUid,
              { ...probeFilters, [splitAxis]: [val] },
              3,
            ),
        );
        for (const list of perBucket) discovered.push(...list);
      } else {
        const scanned = await this.scanCatalogBucket(
          catalogUid,
          probeFilters,
          MAX_SCAN_WAVES_PER_PAGE,
          probe,
        );
        discovered.push(...scanned);
      }
    }

    const deduped = new Map<string, CatalogSearchFamilyPreviewDto>();
    for (const blank of discovered) {
      const physKey = buildPhysicalBlankKey(catalogUid, blank.familyAttributes);
      const existing = deduped.get(physKey);
      if (
        !existing ||
        (blank.isExactSummary && !existing.isExactSummary) ||
        blank.variantCount > existing.variantCount
      ) {
        deduped.set(physKey, blank);
      }
    }

    return {
      blanks: [...deduped.values()],
      totalSkusEstimated,
      attributeHits: probeHits,
    };
  }

  private async discoverUnbrandedSkuBlanks(
    catalogUid: string,
    skuFilters: Record<string, string[]>,
    preferredPrintCodes?: string[],
  ): Promise<CatalogSearchFamilyPreviewDto[]> {
    const probe = await this.requestJson<GelatoSearchProductsResponsePayload>(
      'POST',
      `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(catalogUid)}/products:search`,
      catalogUid,
      { attributeFilters: skuFilters, limit: 1, offset: 0 },
    ).catch(() => null);

    const cutValues = Object.entries(probe?.hits?.attributeHits?.GarmentCut ?? {})
      .filter(([v, count]) => v.trim().length > 0 && count > 0)
      .map(([v]) => v);

    if (cutValues.length <= 1) {
      return this.discoverApparelBucket(
        catalogUid,
        skuFilters,
        preferredPrintCodes,
        0,
      );
    }

    const perCut = await this.runBoundedPool(
      cutValues,
      DISCOVERY_CONCURRENCY,
      (cut) =>
        this.discoverApparelBucket(
          catalogUid,
          { ...skuFilters, GarmentCut: [cut] },
          preferredPrintCodes,
          1,
        ),
    );
    return perCut.flat();
  }

  private async discoverApparelBucket(
    catalogUid: string,
    bucketFilters: Record<string, string[]>,
    preferredPrintCodes: string[] | undefined,
    depth: number,
  ): Promise<CatalogSearchFamilyPreviewDto[]> {
    let payload: GelatoSearchProductsResponsePayload | null = null;
    if (preferredPrintCodes && preferredPrintCodes.length > 0 && !bucketFilters.GarmentPrint) {
      payload = await this.requestJson<GelatoSearchProductsResponsePayload>(
        'POST',
        `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(catalogUid)}/products:search`,
        catalogUid,
        {
          attributeFilters: { ...bucketFilters, GarmentPrint: preferredPrintCodes },
          limit: UPSTREAM_SKU_BATCH_SIZE,
          offset: 0,
        },
      ).catch(() => null);
    }

    if (!payload || (payload.products ?? []).length === 0) {
      payload = await this.requestJson<GelatoSearchProductsResponsePayload>(
        'POST',
        `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(catalogUid)}/products:search`,
        catalogUid,
        {
          attributeFilters: bucketFilters,
          limit: UPSTREAM_SKU_BATCH_SIZE,
          offset: 0,
        },
      ).catch(() => null);
    }

    const products = payload?.products ?? [];
    if (products.length === 0) return [];

    const hits = payload?.hits?.attributeHits ?? {};

    if (depth < 3) {
      for (const axis of APPAREL_SPLIT_AXES) {
        if (bucketFilters[axis]) continue;
        const activeVals = Object.entries(hits[axis] ?? {})
          .filter(([v, count]) => v.trim().length > 0 && count > 0)
          .map(([v]) => v);
        if (activeVals.length > 1) {
          const splitResults = await this.runBoundedPool(
            activeVals,
            DISCOVERY_CONCURRENCY,
            (val) =>
              this.discoverApparelBucket(
                catalogUid,
                { ...bucketFilters, [axis]: [val] },
                preferredPrintCodes,
                depth + 1,
              ),
          );
          return splitResults.flat();
        }
      }
    }

    return materializeHydratedPhysicalBlankPreviews({
      catalogUid,
      products,
      attributeHits: hits,
      ...(preferredPrintCodes?.[0]
        ? { preferredPrintCode: preferredPrintCodes[0] }
        : {}),
      exactFromHits: true,
    });
  }

  private async scanCatalogBucket(
    catalogUid: string,
    filters: Record<string, string[]>,
    maxWaves: number,
    initialPayload?: GelatoSearchProductsResponsePayload,
  ): Promise<CatalogSearchFamilyPreviewDto[]> {
    const collected: GelatoRawProductPayload[] = [];
    let hits: Record<string, Record<string, number>> =
      initialPayload?.hits?.attributeHits ?? {};
    let nextOffset = 0;
    let exhausted = false;

    if (initialPayload) {
      const initialProducts = initialPayload.products ?? [];
      collected.push(...initialProducts);
      nextOffset = initialProducts.length;
      const est = computeFilteredTotalEstimated(
        initialProducts.length,
        hits,
        filters,
      );
      if (
        initialProducts.length < UPSTREAM_SKU_BATCH_SIZE ||
        (est > 0 && nextOffset >= est)
      ) {
        exhausted = true;
      }
    }

    let wave = 0;
    while (!exhausted && wave < maxWaves) {
      const offsets = Array.from(
        { length: PARALLEL_BATCH_WAVE_SIZE },
        (_, idx) => nextOffset + idx * UPSTREAM_SKU_BATCH_SIZE,
      );
      const payloads = await Promise.all(
        offsets.map((skuOffset) =>
          this.requestJson<GelatoSearchProductsResponsePayload>(
            'POST',
            `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(catalogUid)}/products:search`,
            catalogUid,
            {
              attributeFilters: filters,
              limit: UPSTREAM_SKU_BATCH_SIZE,
              offset: skuOffset,
            },
          ),
        ),
      );

      for (let i = 0; i < payloads.length; i += 1) {
        const p = payloads[i]!;
        const batch = p.products ?? [];
        if (p.hits?.attributeHits && Object.keys(p.hits.attributeHits).length > 0) {
          hits = p.hits.attributeHits;
        }
        collected.push(...batch);
        nextOffset = offsets[i]! + batch.length;
        const est = computeFilteredTotalEstimated(nextOffset, hits, filters);
        if (
          batch.length < UPSTREAM_SKU_BATCH_SIZE ||
          (est > 0 && nextOffset >= est)
        ) {
          exhausted = true;
          break;
        }
      }
      wave += 1;
    }

    return materializeHydratedPhysicalBlankPreviews({
      catalogUid,
      products: collected,
      attributeHits: hits,
      exactFromHits: exhausted,
    });
  }

  private filterAndSortPhysicalBlanks(
    blanks: readonly CatalogSearchFamilyPreviewDto[],
    rawSearch: string | undefined,
    sortBy: CatalogSearchSortBy,
  ): CatalogSearchFamilyPreviewDto[] {
    const tokens = (rawSearch ?? '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const filtered =
      tokens.length === 0
        ? [...blanks]
        : blanks.filter((b) => {
            const haystack = [
              b.brand ?? '',
              b.familyAttributes.ApparelManufacturerSKU ?? '',
              b.familyTitle,
              b.familyAttributes.GarmentCut ?? '',
              b.familyAttributes.GarmentQuality ?? '',
              b.familyAttributes.GarmentSubcategory ?? '',
              b.fabricSummary ?? '',
            ]
              .join(' ')
              .toLowerCase();
            return tokens.every((t) => haystack.includes(t));
          });

    return filtered.sort((a, b) => {
      if (sortBy === 'brand_asc') {
        const labelA = (a.brand ?? a.familyTitle).toLowerCase();
        const labelB = (b.brand ?? b.familyTitle).toLowerCase();
        return labelA.localeCompare(labelB) || a.familyTitle.localeCompare(b.familyTitle);
      }
      if (sortBy === 'most_colors') {
        const cA = Math.max(a.colorOptions.length, a.colorSwatches.length);
        const cB = Math.max(b.colorOptions.length, b.colorSwatches.length);
        return (
          cB - cA ||
          b.variantCount - a.variantCount ||
          a.familyTitle.localeCompare(b.familyTitle)
        );
      }
      if (sortBy === 'most_variants') {
        return (
          b.variantCount - a.variantCount ||
          a.familyTitle.localeCompare(b.familyTitle)
        );
      }
      // 'default': branded blanks alphabetically first, unbranded blanks after
      const aBranded = a.brand ? 0 : 1;
      const bBranded = b.brand ? 0 : 1;
      if (aBranded !== bBranded) return aBranded - bBranded;
      return a.familyTitle.localeCompare(b.familyTitle);
    });
  }

  private async discoverSiblingPrintConfigs(
    catalogUid: string,
    familyAttributes: Record<string, string>,
  ): Promise<CatalogPrintConfigOptionDto[] | undefined> {
    const printAttrKey = familyAttributes.GarmentPrint
      ? 'GarmentPrint'
      : familyAttributes.ColorType
        ? 'ColorType'
        : null;
    if (!printAttrKey) return undefined;

    const basePhysical = stripPrintAttributes(familyAttributes);
    const cacheKey = `${catalogUid}::${buildPhysicalBlankKey(catalogUid, familyAttributes)}::${printAttrKey}`;
    const cached = this.getCached(this.siblingPrintCodesCache, cacheKey);
    if (cached) return cached;

    const siblingFilters: Record<string, string[]> = { ProductStatus: ['activated'] };
    for (const [k, v] of Object.entries(basePhysical)) {
      if (v && v.trim().length > 0) siblingFilters[k] = [v];
    }

    const discoveredCodes = new Set<string>();
    if (familyAttributes[printAttrKey]) {
      discoveredCodes.add(familyAttributes[printAttrKey]!);
    }

    if (this.mode === 'mock') {
      const { payload } = await this.loadMockSearchPayload(
        catalogUid,
        siblingFilters,
        100,
        0,
      );
      for (const p of payload.products ?? []) {
        const val = p.attributes?.[printAttrKey];
        if (val?.trim()) discoveredCodes.add(val.trim());
      }
    } else {
      const payload = await this.requestJson<GelatoSearchProductsResponsePayload>(
        'POST',
        `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(catalogUid)}/products:search`,
        catalogUid,
        { attributeFilters: siblingFilters, limit: 1, offset: 0 },
      ).catch(() => null);
      const hitMap = payload?.hits?.attributeHits?.[printAttrKey];
      if (hitMap) {
        for (const [code, count] of Object.entries(hitMap)) {
          if (count > 0 && code.trim()) discoveredCodes.add(code.trim());
        }
      }
      for (const p of payload?.products ?? []) {
        const val = p.attributes?.[printAttrKey];
        if (val?.trim()) discoveredCodes.add(val.trim());
      }
    }

    const options = buildPrintConfigOptions(
      catalogUid,
      basePhysical,
      [...discoveredCodes],
      printAttrKey,
    );
    this.setCached(this.siblingPrintCodesCache, cacheKey, options, CACHE_TTL_MS);
    return options;
  }

  public async hydrateFamilyPreviews(
    catalogUid: string,
    request: HydrateCatalogFamiliesRequest,
  ): Promise<HydrateCatalogFamiliesResponseDto> {
    const trimmed = catalogUid.trim();
    const country = request.country.trim().toUpperCase();
    const currency = request.currency.trim().toUpperCase();
    const summaries: HydratedCatalogFamilySummaryDto[] = new Array(
      request.families.length,
    );

    let cursor = 0;
    const workerCount = Math.min(HYDRATE_CONCURRENCY, request.families.length);

    const runWorker = async () => {
      while (cursor < request.families.length) {
        const index = cursor;
        cursor += 1;
        const item = request.families[index]!;
        summaries[index] = await this.hydrateSingleFamilyPreview(
          trimmed,
          country,
          currency,
          item.familyKey,
          item.familyAttributes,
          item.sampleProductUid,
        );
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

    return {
      catalogUid: trimmed,
      country,
      currency,
      summaries,
    };
  }

  private getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | undefined {
    const entry = map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      map.delete(key);
      return undefined;
    }
    return entry.value;
  }

  private setCached<T>(
    map: Map<string, CacheEntry<T>>,
    key: string,
    value: T,
    ttlMs = CACHE_TTL_MS,
  ): void {
    if (map.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = map.keys().next().value;
      if (oldestKey !== undefined) {
        map.delete(oldestKey);
      }
    }
    map.set(key, { expiresAt: Date.now() + ttlMs, value });
  }

  private async hydrateSingleFamilyPreview(
    catalogUid: string,
    country: string,
    currency: string,
    familyKey: string,
    familyAttributes: Record<string, string>,
    sampleProductUid: string,
  ): Promise<HydratedCatalogFamilySummaryDto> {
    const familyCacheKey = `${catalogUid}::${familyKey}`;
    let cachedSummary = this.getCached(this.familySummaryCache, familyCacheKey);

    if (!cachedSummary) {
      const filters: Record<string, string[]> = { ProductStatus: ['activated'] };
      for (const [k, v] of Object.entries(familyAttributes)) {
        if (v && v.trim().length > 0) {
          filters[k] = [v];
        }
      }

      if (this.mode === 'mock') {
        const { payload, totalFiltered } = await this.loadMockSearchPayload(
          catalogUid,
          filters,
          100,
          0,
        );
        const mapped = mapHydratedFamilySummary({
          familyKey,
          familyAttributes,
          raw: payload,
          totalOverride: totalFiltered,
          basePrice: null,
        });
        const { basePrice: _ignored, ...rest } = mapped;
        cachedSummary = rest;
      } else {
        const payload = await this.requestJson<GelatoSearchProductsResponsePayload>(
          'POST',
          `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(catalogUid)}/products:search`,
          catalogUid,
          { attributeFilters: filters, limit: 100, offset: 0 },
        );
        const mapped = mapHydratedFamilySummary({
          familyKey,
          familyAttributes,
          raw: payload,
          basePrice: null,
        });
        const { basePrice: _ignored, ...rest } = mapped;
        cachedSummary = rest;
      }

      this.setCached(this.familySummaryCache, familyCacheKey, cachedSummary);
    }

    const priceResp = await this.fetchVariantPrices({
      productUids: [sampleProductUid],
      country,
      currency,
    }).catch(() => null);
    const quote = priceResp?.quotes[0] ?? null;
    const basePrice: CatalogFamilyBasePriceDto | null = quote
      ? {
          country: quote.country,
          currency: quote.currency,
          unitCostCents: quote.unitCostCents,
        }
      : null;

    return {
      ...cachedSummary,
      basePrice,
    };
  }

  public async getFamilyVariants(
    catalogUid: string,
    request: CatalogFamilyVariantsRequest,
  ): Promise<CatalogFamilyVariantsResponseDto> {
    const trimmedCatalog = catalogUid.trim();
    const familyKey = request.familyKey.trim();
    const cacheKey = `${trimmedCatalog}::${familyKey}`;
    const cached = this.getCached(this.familyVariantsCache, cacheKey);
    if (cached) return cached;

    let familyAttributes = { ...(request.familyAttributes ?? {}) };
    if (Object.keys(familyAttributes).length === 0) {
      familyAttributes = await this.resolveFamilyAttributesForKey(
        trimmedCatalog,
        familyKey,
      );
    }

    const filters: Record<string, string[]> = { ProductStatus: ['activated'] };
    for (const [k, v] of Object.entries(familyAttributes)) {
      if (v && v.trim().length > 0) {
        filters[k] = [v];
      }
    }

    const collectedProducts: GelatoRawProductPayload[] = [];
    if (this.mode === 'mock') {
      const { payload } = await this.loadMockSearchPayload(
        trimmedCatalog,
        filters,
        MAX_FAMILY_VARIANT_SKUS,
        0,
      );
      collectedProducts.push(...(payload.products ?? []));
    } else {
      let skuOffset = 0;
      while (skuOffset < MAX_FAMILY_VARIANT_SKUS) {
        const payload = await this.requestJson<GelatoSearchProductsResponsePayload>(
          'POST',
          `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(trimmedCatalog)}/products:search`,
          trimmedCatalog,
          {
            attributeFilters: filters,
            limit: UPSTREAM_SKU_BATCH_SIZE,
            offset: skuOffset,
          },
        );
        const batch = payload.products ?? [];
        collectedProducts.push(...batch);
        if (batch.length < UPSTREAM_SKU_BATCH_SIZE) {
          break;
        }
        skuOffset += batch.length;
      }
    }

    const mapped = mapGelatoFamilyVariantsResponse({
      catalogUid: trimmedCatalog,
      familyKey,
      familyAttributes,
      products: collectedProducts,
    });
    if (!mapped) {
      throw new ProviderAdapterError(
        'PROVIDER_FAMILY_NOT_FOUND',
        `Product family ${familyKey} in catalog ${trimmedCatalog} was not found.`,
        false,
        404,
      );
    }

    const availablePrintConfigs = await this.discoverSiblingPrintConfigs(
      trimmedCatalog,
      mapped.familyAttributes,
    );
    const enriched: CatalogFamilyVariantsResponseDto = availablePrintConfigs
      ? { ...mapped, availablePrintConfigs }
      : mapped;

    this.setCached(this.familyVariantsCache, cacheKey, enriched);
    return enriched;
  }

  public async getFamilyPrintZones(
    catalogUid: string,
    request: CatalogFamilyPrintZonesRequest,
  ): Promise<CatalogFamilyPrintZonesResponseDto> {
    const trimmedCatalog = catalogUid.trim();
    const familyKey = request.familyKey.trim();

    let familyAttributes = { ...(request.familyAttributes ?? {}) };
    if (Object.keys(familyAttributes).length === 0) {
      familyAttributes = await this.resolveFamilyAttributesForKey(
        trimmedCatalog,
        familyKey,
      );
    }

    // Query sibling products matching physical garment attributes (excluding GarmentPrint / ColorType)
    const siblingFilters: Record<string, string[]> = { ProductStatus: ['activated'] };
    for (const [k, v] of Object.entries(familyAttributes)) {
      if (k === 'GarmentPrint' || k === 'ColorType') continue;
      if (v && v.trim().length > 0) {
        siblingFilters[k] = [v];
      }
    }

    const discoveredCodes = new Set<string>();
    const collectFromSearch = (payload: GelatoSearchProductsResponsePayload) => {
      const printHits = payload.hits?.attributeHits?.GarmentPrint;
      if (printHits) {
        for (const code of Object.keys(printHits)) {
          if (code.trim()) discoveredCodes.add(code.trim());
        }
      }
      const colorTypeHits = payload.hits?.attributeHits?.ColorType;
      if (colorTypeHits) {
        for (const code of Object.keys(colorTypeHits)) {
          if (code.trim()) discoveredCodes.add(code.trim());
        }
      }
      for (const p of payload.products ?? []) {
        const gp = p.attributes?.GarmentPrint;
        if (gp?.trim()) discoveredCodes.add(gp.trim());
        const ct = p.attributes?.ColorType;
        if (ct?.trim()) discoveredCodes.add(ct.trim());
      }
    };

    if (this.mode === 'mock') {
      const { payload } = await this.loadMockSearchPayload(
        trimmedCatalog,
        siblingFilters,
        100,
        0,
      );
      collectFromSearch(payload);
    } else {
      const payload = await this.requestJson<GelatoSearchProductsResponsePayload>(
        'POST',
        `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(trimmedCatalog)}/products:search`,
        trimmedCatalog,
        { attributeFilters: siblingFilters, limit: 100, offset: 0 },
      ).catch(() => null);
      if (payload) collectFromSearch(payload);
    }

    // Also include catalog-level GarmentPrint / ColorType attribute values when available
    const catalogDetail = await this.getCatalog(trimmedCatalog).catch(() => null);
    if (catalogDetail) {
      for (const attr of catalogDetail.attributes) {
        if (attr.attributeUid === 'GarmentPrint' || attr.attributeUid === 'ColorType') {
          for (const val of attr.values) {
            if (val.valueUid.trim()) discoveredCodes.add(val.valueUid.trim());
          }
        }
      }
    }

    const zones = mapGelatoPrintZonesFromCodes({
      catalogUid: trimmedCatalog,
      familyAttributes,
      discoveredCodes: [...discoveredCodes],
    });

    return {
      provider: 'gelato',
      catalogUid: trimmedCatalog,
      familyKey,
      zones,
    };
  }

  private async resolveFamilyAttributesForKey(
    catalogUid: string,
    familyKey: string,
  ): Promise<Record<string, string>> {
    for (const [key, entry] of this.familyIndexCache.entries()) {
      if (Date.now() > entry.expiresAt) continue;
      if (!key.startsWith(`["${catalogUid}"`)) continue;
      const found = entry.value.groupsByKey.get(familyKey);
      if (found) return { ...found.familyAttributes };
    }

    let offset = 0;
    for (let page = 0; page < 20; page += 1) {
      const res = await this.searchCatalogProducts(catalogUid, {
        limit: 50,
        offset,
      });
      const match = res.families.find((f) => f.familyKey === familyKey);
      if (match) return { ...match.familyAttributes };
      if (!res.hasMore || res.families.length === 0) break;
      offset += res.families.length;
    }

    throw new ProviderAdapterError(
      'PROVIDER_FAMILY_NOT_FOUND',
      `Product family ${familyKey} in catalog ${catalogUid} could not be resolved.`,
      false,
      404,
    );
  }

  public async resolveProductByUid(
    request: ResolveSupplierProductRequest,
  ): Promise<ResolveSupplierProductResponseDto> {
    const uid = request.productUid.trim();
    const explicitCatalog = request.catalogUid?.trim() || undefined;
    const cacheKey = `${uid}::${explicitCatalog ?? ''}`;
    const cached = this.getCached(this.resolvedProductCache, cacheKey);
    if (cached) return cached;

    const rawProduct =
      this.mode === 'mock'
        ? await this.findMockProductByUid(uid)
        : await this.requestJson<GelatoRawProductPayload>(
            'GET',
            `https://product.gelatoapis.com/v3/products/${encodeURIComponent(uid)}`,
            uid,
          );

    const mapped = mapGelatoProductToVariantAndFamilyMeta(rawProduct, explicitCatalog);
    let resolvedCatalogUid = mapped.catalogUid;

    if (resolvedCatalogUid === 'raw-catalog') {
      const catalogs = await this.listCatalogs().catch(() => []);
      const garmentCat = rawProduct.attributes?.GarmentCategory?.trim().toLowerCase() ?? '';
      const uidLower = uid.toLowerCase();
      const matchedCatalog = catalogs.find((c) => {
        const cLower = c.catalogUid.toLowerCase();
        return (
          (garmentCat && (cLower === garmentCat || cLower === `${garmentCat}s`)) ||
          uidLower.includes(cLower)
        );
      });
      if (matchedCatalog) {
        resolvedCatalogUid = matchedCatalog.catalogUid;
      }
    }

    const remapped =
      resolvedCatalogUid !== mapped.catalogUid
        ? mapGelatoProductToVariantAndFamilyMeta(rawProduct, resolvedCatalogUid)
        : mapped;

    let family: CatalogFamilyVariantsResponseDto | null = null;
    let fallbackSingleVariant = false;

    if (resolvedCatalogUid !== 'raw-catalog') {
      try {
        const siblingFamily = await this.getFamilyVariants(resolvedCatalogUid, {
          familyKey: remapped.externalFamilyKey,
          familyAttributes: remapped.familyAttributes,
        });
        const hasMatched = siblingFamily.variants.some(
          (v) => v.externalProductUid === remapped.variant.externalProductUid,
        );
        if (hasMatched) {
          family = siblingFamily;
        } else {
          const combined = [...siblingFamily.variants, remapped.variant].sort((a, b) =>
            a.title.localeCompare(b.title),
          );
          family = {
            ...siblingFamily,
            totalVariants: combined.length,
            variants: combined,
          };
        }
      } catch (err) {
        if (err instanceof ProviderAdapterError && err.retryable) {
          throw err;
        }
        family = null;
      }
    }

    if (!family) {
      fallbackSingleVariant = true;
      family = mapGelatoFamilyVariantsResponse({
        catalogUid: resolvedCatalogUid,
        familyKey: remapped.externalFamilyKey,
        familyAttributes: remapped.familyAttributes,
        products: [rawProduct],
      });
    }

    if (!family) {
      throw new ProviderAdapterError(
        'PROVIDER_PRODUCT_NOT_FOUND',
        `Gelato product ${uid} could not be mapped to a catalog family.`,
        false,
        404,
      );
    }

    const result: ResolveSupplierProductResponseDto = {
      matchedProductUid: remapped.variant.externalProductUid,
      catalogUid: family.catalogUid,
      fallbackSingleVariant,
      family,
    };
    this.setCached(this.resolvedProductCache, cacheKey, result);
    return result;
  }

  private async findMockProductByUid(uid: string): Promise<GelatoRawProductPayload> {
    let entries: string[] = [];
    try {
      entries = await fs.readdir(this.fixturesDir);
    } catch {
      entries = [];
    }

    const singleFiles = entries
      .filter((name) => name.startsWith('gelato-product-') && name.endsWith('.json'))
      .sort();
    for (const file of singleFiles) {
      try {
        const parsed = JSON.parse(
          await fs.readFile(path.join(this.fixturesDir, file), 'utf8'),
        ) as GelatoRawProductPayload;
        if (parsed.productUid?.trim() === uid) {
          return parsed;
        }
      } catch {
        // ignore malformed fixture
      }
    }

    const searchFiles = entries
      .filter((name) => name.startsWith('gelato-search-') && name.endsWith('.json'))
      .sort();
    for (const file of searchFiles) {
      try {
        const parsed = JSON.parse(
          await fs.readFile(path.join(this.fixturesDir, file), 'utf8'),
        ) as GelatoSearchProductsResponsePayload;
        const match = (parsed.products ?? []).find((p) => p.productUid?.trim() === uid);
        if (match) return match;
      } catch {
        // ignore malformed fixture
      }
    }

    throw new ProviderAdapterError(
      'PROVIDER_PRODUCT_NOT_FOUND',
      `Gelato product ${uid} not found in mock fixtures.`,
      false,
      404,
    );
  }

  public async fetchVariantPrices(
    request: CatalogVariantPricesRequest,
  ): Promise<CatalogVariantPricesResponseDto> {
    const uniqueUids = [
      ...new Set(request.productUids.map((u) => u.trim()).filter(Boolean)),
    ];
    if (uniqueUids.length === 0 || uniqueUids.length > 15) {
      throw new ProviderAdapterError(
        'INVALID_PRICE_BATCH',
        'productUids must contain between 1 and 15 unique product UIDs.',
        false,
        400,
      );
    }

    const normalizedCountry = request.country.trim().toUpperCase();
    const normalizedCurrency = request.currency.trim().toUpperCase();
    const quotesByUid = new Map<string, CatalogVariantPriceQuoteDto | null>();
    const uncachedUids: string[] = [];

    for (const uid of uniqueUids) {
      const cacheKey = `${uid}::${normalizedCountry}::${normalizedCurrency}`;
      const cached = this.getCached(this.variantPriceQuoteCache, cacheKey);
      if (cached !== undefined) {
        quotesByUid.set(uid, cached);
      } else {
        uncachedUids.push(uid);
      }
    }

    if (uncachedUids.length > 0) {
      if (this.mode === 'mock') {
        const pricesRaw = await fs.readFile(
          path.join(this.fixturesDir, 'gelato-prices.json'),
          'utf8',
        );
        const fixtureMap = JSON.parse(pricesRaw) as Record<
          string,
          Record<string, GelatoProductPriceEntryPayload[]>
        >;
        const marketKey = `${normalizedCountry}:${normalizedCurrency}`;
        const fetchedAt = new Date().toISOString();

        for (const uid of uncachedUids) {
          const entries = fixtureMap[uid]?.[marketKey];
          let quote: CatalogVariantPriceQuoteDto | null = null;
          if (entries && entries.length > 0) {
            try {
              const mapped = mapGelatoPricesResponse(
                uid,
                entries,
                normalizedCountry,
                normalizedCurrency,
              );
              quote = {
                externalProductUid: uid,
                country: mapped.country,
                currency: mapped.currency,
                unitCostCents: mapped.unitCostCents,
                priceFetchedAt: fetchedAt,
              };
            } catch {
              quote = null;
            }
          }
          quotesByUid.set(uid, quote);
          this.setCached(
            this.variantPriceQuoteCache,
            `${uid}::${normalizedCountry}::${normalizedCurrency}`,
            quote,
          );
        }
      } else {
        let cursor = 0;
        const workerCount = Math.min(HYDRATE_CONCURRENCY, uncachedUids.length);

        const runWorker = async () => {
          while (cursor < uncachedUids.length) {
            const idx = cursor;
            cursor += 1;
            const uid = uncachedUids[idx]!;
            const url =
              `https://product.gelatoapis.com/v3/products/${encodeURIComponent(uid)}/prices` +
              `?country=${encodeURIComponent(normalizedCountry)}&currency=${encodeURIComponent(normalizedCurrency)}`;
            let quote: CatalogVariantPriceQuoteDto | null = null;
            try {
              const entries = await this.requestJson<GelatoProductPriceEntryPayload[]>(
                'GET',
                url,
                uid,
              );
              if (Array.isArray(entries) && entries.length > 0) {
                const mapped = mapGelatoPricesResponse(
                  uid,
                  entries,
                  normalizedCountry,
                  normalizedCurrency,
                );
                quote = {
                  externalProductUid: uid,
                  country: mapped.country,
                  currency: mapped.currency,
                  unitCostCents: mapped.unitCostCents,
                  priceFetchedAt: new Date().toISOString(),
                };
              }
            } catch (err) {
              if (err instanceof ProviderAdapterError && err.retryable) {
                throw err;
              }
              quote = null;
            }
            quotesByUid.set(uid, quote);
            this.setCached(
              this.variantPriceQuoteCache,
              `${uid}::${normalizedCountry}::${normalizedCurrency}`,
              quote,
            );
          }
        };

        await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
      }
    }

    const quotes: CatalogVariantPriceQuoteDto[] = [];
    const missingProductUids: string[] = [];
    for (const uid of uniqueUids) {
      const q = quotesByUid.get(uid) ?? null;
      if (q) {
        quotes.push(q);
      } else {
        missingProductUids.push(uid);
      }
    }

    return {
      provider: 'gelato',
      country: normalizedCountry,
      currency: normalizedCurrency,
      quotes,
      missingProductUids,
    };
  }

  private async loadMockSearchPayload(
    catalogUid: string,
    attributeFilters: Record<string, string[]>,
    limit: number,
    offset: number,
  ): Promise<{
    payload: GelatoSearchProductsResponsePayload;
    totalFiltered: number;
  }> {
    const file = path.join(this.fixturesDir, `gelato-search-${catalogUid}.json`);
    let parsed: GelatoSearchProductsResponsePayload;
    try {
      parsed = JSON.parse(
        await fs.readFile(file, 'utf8'),
      ) as GelatoSearchProductsResponsePayload;
    } catch {
      return {
        payload: { products: [], hits: { attributeHits: {} } },
        totalFiltered: 0,
      };
    }

    const filtered = (parsed.products ?? []).filter((p) => {
      const attrs = p.attributes ?? {};
      for (const [k, allowed] of Object.entries(attributeFilters)) {
        if (!allowed || allowed.length === 0) continue;
        const val = attrs[k];
        if (!val || !allowed.includes(val)) return false;
      }
      return true;
    });

    return {
      payload: {
        products: filtered.slice(offset, offset + limit),
        hits: parsed.hits ?? { attributeHits: {} },
      },
      totalFiltered: filtered.length,
    };
  }

  private async sleepMs(delayMs: number): Promise<void> {
    if (delayMs <= 0) return;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, delayMs);
    });
  }

  private computeRetryDelayMs(attempt: number, response?: Response): number {
    if (this.retryBaseDelayMs === 0) return 0;
    const retryAfterHeader = response?.headers.get('retry-after');
    if (retryAfterHeader) {
      const parsedSeconds = Number(retryAfterHeader);
      if (Number.isFinite(parsedSeconds) && parsedSeconds >= 0) {
        return Math.min(MAX_RETRY_AFTER_MS, Math.round(parsedSeconds * 1000));
      }
    }
    return Math.min(MAX_RETRY_AFTER_MS, this.retryBaseDelayMs * 2 ** attempt);
  }

  private async requestJson<T>(
    method: 'GET' | 'POST',
    url: string,
    targetId: string,
    body?: unknown,
  ): Promise<T> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      let response: Response;
      try {
        response = await this.fetchFn(url, {
          method,
          headers: {
            'User-Agent': USER_AGENT,
            'X-API-KEY': this.apiKey ?? '',
            Accept: 'application/json',
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
      } catch (err) {
        if (attempt < this.maxRetries) {
          await this.sleepMs(this.computeRetryDelayMs(attempt));
          continue;
        }
        throw new ProviderAdapterError(
          'PROVIDER_NETWORK_ERROR',
          `Network error calling Gelato API for ${targetId}: ${(err as Error).message}`,
          true,
        );
      }

      if (response.status === 429) {
        if (attempt < this.maxRetries) {
          await this.sleepMs(this.computeRetryDelayMs(attempt, response));
          continue;
        }
        throw new ProviderAdapterError(
          'PROVIDER_RATE_LIMITED',
          `Gelato API rate limited request for ${targetId}.`,
          true,
          429,
        );
      }

      if (response.status >= 500) {
        if (attempt < this.maxRetries) {
          await this.sleepMs(this.computeRetryDelayMs(attempt, response));
          continue;
        }
        throw new ProviderAdapterError(
          'PROVIDER_UPSTREAM_ERROR',
          `Gelato API upstream error (${response.status}) for ${targetId}.`,
          true,
          response.status,
        );
      }

      if (response.status === 404) {
        throw new ProviderAdapterError(
          'PROVIDER_PRODUCT_NOT_FOUND',
          `Gelato resource ${targetId} not found.`,
          false,
          404,
        );
      }

      if (response.status >= 400) {
        throw new ProviderAdapterError(
          'PROVIDER_CLIENT_ERROR',
          `Gelato API rejected request for ${targetId} (${response.status}).`,
          false,
          response.status,
        );
      }

      return (await response.json()) as T;
    }

    throw new ProviderAdapterError(
      'PROVIDER_UPSTREAM_ERROR',
      `Gelato API upstream retry limit reached for ${targetId}.`,
      true,
    );
  }
}

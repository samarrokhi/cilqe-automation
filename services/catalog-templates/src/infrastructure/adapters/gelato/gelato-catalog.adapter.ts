import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  CatalogFamilyBasePriceDto,
  CatalogSearchRequest,
  CatalogSearchResponseDto,
  HydrateCatalogFamiliesRequest,
  HydrateCatalogFamiliesResponseDto,
  HydratedCatalogFamilySummaryDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
} from '@cilqe/generated-types';
import { resolveProviderConfig, type ProviderMode } from '@cilqe/observability';
import type {
  NormalizedMarketPrice,
  NormalizedRawProductFamily,
} from '@cilqe/temporal-contracts';
import type { ProviderCatalogAdapter } from '../../../domain/ports/provider-catalog.adapter.js';
import { ProviderAdapterError } from '../../../domain/ports/provider-template.adapter.js';
import {
  computeFilteredTotalEstimated,
  groupGelatoProductsIntoFamilies,
  mapGelatoCatalogDetailResponse,
  mapGelatoCatalogsResponse,
  mapHydratedFamilySummary,
  materializeFamilyPreview,
  mergeGelatoProductsIntoFamilyIndex,
  type GelatoCatalogDetailPayload,
  type GelatoCatalogListEnvelope,
  type GelatoRawProductPayload,
  type GelatoSearchProductsResponsePayload,
  type MutableFamilyGroup,
} from './gelato-catalog.mapper.js';
import {
  mapGelatoPricesResponse,
  type GelatoProductPriceEntryPayload,
} from './gelato-template.mapper.js';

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

interface CacheEntry<T> {
  readonly expiresAt: number;
  readonly value: T;
}

interface FamilyIndexState {
  readonly orderedGroups: MutableFamilyGroup[];
  readonly groupsByKey: Map<string, MutableFamilyGroup>;
  nextUpstreamSkuOffset: number;
  upstreamExhausted: boolean;
  totalSkusEstimated: number;
  attributeHits: Record<string, Record<string, number>>;
}

export interface GelatoCatalogAdapterOptions {
  readonly mode?: ProviderMode;
  readonly apiKey?: string;
  readonly fetchFn?: typeof fetch;
  readonly fixturesDir?: string;
}

export class GelatoCatalogAdapter implements ProviderCatalogAdapter {
  public readonly provider = 'gelato' as const;
  private readonly mode: ProviderMode;
  private readonly apiKey: string | undefined;
  private readonly fetchFn: typeof fetch;
  private readonly fixturesDir: string;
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
  private readonly familyIndexLocks = new Map<string, Promise<void>>();
  private readonly familySummaryCache = new Map<
    string,
    CacheEntry<Omit<HydratedCatalogFamilySummaryDto, 'basePrice'>>
  >();
  private readonly unitPriceCache = new Map<
    string,
    CacheEntry<CatalogFamilyBasePriceDto | null>
  >();

  public constructor(options: GelatoCatalogAdapterOptions = {}) {
    this.mode =
      options.mode ?? resolveProviderConfig(process.env, 'CATALOG_PROVIDER_MODE').mode;
    this.apiKey = options.apiKey ?? process.env.GELATO_API_KEY;
    this.fetchFn = options.fetchFn ?? fetch;
    this.fixturesDir = options.fixturesDir ?? FIXTURES_DIR;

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

    const priceCacheKey = `${sampleProductUid}::${country}::${currency}`;
    let basePrice = this.getCached(this.unitPriceCache, priceCacheKey);
    if (basePrice === undefined) {
      try {
        const priceMap = await this.fetchUnitPricesBestEffort(
          [sampleProductUid],
          country,
          currency,
        );
        const found = priceMap[sampleProductUid];
        basePrice = found
          ? {
              country: found.country,
              currency: found.currency,
              unitCostCents: found.unitCostCents,
            }
          : null;
      } catch {
        basePrice = null;
      }
      this.setCached(this.unitPriceCache, priceCacheKey, basePrice);
    }

    return {
      ...cachedSummary,
      basePrice,
    };
  }

  public async fetchAndGroupCatalogSearch(input: {
    catalogUid: string;
    attributeFilters?: Record<string, string[]>;
    limit?: number;
    offset?: number;
  }): Promise<NormalizedRawProductFamily[]> {
    const trimmed = input.catalogUid.trim();
    const attributeFilters: Record<string, string[]> = {
      ...(input.attributeFilters ?? {}),
    };
    if (!attributeFilters.ProductStatus) {
      attributeFilters.ProductStatus = ['activated'];
    }
    const limit = input.limit ?? 50;
    const offset = input.offset ?? 0;

    const payload =
      this.mode === 'mock'
        ? (await this.loadMockSearchPayload(trimmed, attributeFilters, limit, offset))
            .payload
        : await this.requestJson<GelatoSearchProductsResponsePayload>(
            'POST',
            `https://product.gelatoapis.com/v3/catalogs/${encodeURIComponent(trimmed)}/products:search`,
            trimmed,
            { attributeFilters, limit, offset },
          );

    return groupGelatoProductsIntoFamilies(payload.products ?? [], {
      catalogUid: trimmed,
      mergeVariantsOnly: false,
    });
  }

  public async fetchAndGroupProductUids(productUids: readonly string[]): Promise<{
    families: NormalizedRawProductFamily[];
    failedItems: Array<{ externalId: string; errorCode: string; errorMessage: string }>;
  }> {
    const products: GelatoRawProductPayload[] = [];
    const failedItems: Array<{
      externalId: string;
      errorCode: string;
      errorMessage: string;
    }> = [];

    for (const rawUid of productUids) {
      const uid = rawUid.trim();
      if (!uid) continue;
      try {
        const product = await this.fetchSingleRawProduct(uid);
        products.push(product);
      } catch (err) {
        if (err instanceof ProviderAdapterError) {
          if (err.retryable) throw err;
          failedItems.push({
            externalId: uid,
            errorCode: err.code,
            errorMessage: err.message,
          });
        } else {
          failedItems.push({
            externalId: uid,
            errorCode: 'PROVIDER_PRODUCT_ERROR',
            errorMessage: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    const families = groupGelatoProductsIntoFamilies(products, {
      mergeVariantsOnly: true,
    });
    return { families, failedItems };
  }

  public async fetchUnitPricesBestEffort(
    productUids: readonly string[],
    country: string,
    currency: string,
  ): Promise<Record<string, NormalizedMarketPrice>> {
    const uniqueUids = [...new Set(productUids.map((u) => u.trim()).filter(Boolean))];
    const normalizedCountry = country.trim().toUpperCase();
    const normalizedCurrency = currency.trim().toUpperCase();
    const results: Record<string, NormalizedMarketPrice> = {};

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

      for (const uid of uniqueUids) {
        const entries = fixtureMap[uid]?.[marketKey];
        if (!entries || entries.length === 0) continue;
        try {
          results[uid] = mapGelatoPricesResponse(
            uid,
            entries,
            normalizedCountry,
            normalizedCurrency,
          );
        } catch {
          // Best-effort: skip missing/invalid single SKU price
        }
      }
      return results;
    }

    for (const uid of uniqueUids) {
      const url =
        `https://product.gelatoapis.com/v3/products/${encodeURIComponent(uid)}/prices` +
        `?country=${encodeURIComponent(normalizedCountry)}&currency=${encodeURIComponent(normalizedCurrency)}`;
      try {
        const entries = await this.requestJson<GelatoProductPriceEntryPayload[]>(
          'GET',
          url,
          uid,
        );
        if (Array.isArray(entries) && entries.length > 0) {
          results[uid] = mapGelatoPricesResponse(
            uid,
            entries,
            normalizedCountry,
            normalizedCurrency,
          );
        }
      } catch (err) {
        if (err instanceof ProviderAdapterError && err.retryable) {
          throw err;
        }
        // Best-effort: skip non-retryable missing/invalid SKU price
      }
    }

    return results;
  }

  private async fetchSingleRawProduct(
    productUid: string,
  ): Promise<GelatoRawProductPayload> {
    if (this.mode === 'mock') {
      const candidates = ['t-shirts', 'mugs', 'posters'];
      for (const cat of candidates) {
        const searchFile = path.join(this.fixturesDir, `gelato-search-${cat}.json`);
        try {
          const parsed = JSON.parse(
            await fs.readFile(searchFile, 'utf8'),
          ) as GelatoSearchProductsResponsePayload;
          const found = parsed.products?.find((p) => p.productUid === productUid);
          if (found) return found;
        } catch {
          // ignore missing fixture
        }
      }

      const singleFile = path.join(
        this.fixturesDir,
        'gelato-product-sttu200-black-xxs.json',
      );
      try {
        const parsed = JSON.parse(
          await fs.readFile(singleFile, 'utf8'),
        ) as GelatoRawProductPayload;
        if (parsed.productUid === productUid) return parsed;
      } catch {
        // ignore
      }

      throw new ProviderAdapterError(
        'PROVIDER_PRODUCT_NOT_FOUND',
        `Gelato product ${productUid} was not found.`,
        false,
        404,
      );
    }

    return this.requestJson<GelatoRawProductPayload>(
      'GET',
      `https://product.gelatoapis.com/v3/products/${encodeURIComponent(productUid)}`,
      productUid,
    );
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

  private async requestJson<T>(
    method: 'GET' | 'POST',
    url: string,
    targetId: string,
    body?: unknown,
  ): Promise<T> {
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
      throw new ProviderAdapterError(
        'PROVIDER_NETWORK_ERROR',
        `Network error calling Gelato API for ${targetId}: ${(err as Error).message}`,
        true,
      );
    }

    if (response.status === 429) {
      throw new ProviderAdapterError(
        'PROVIDER_RATE_LIMITED',
        `Gelato API rate limited request for ${targetId}.`,
        true,
        429,
      );
    }

    if (response.status >= 500) {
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
}

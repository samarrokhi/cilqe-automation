'use client';

import type {
  BlankFamilyReadinessItemDto,
  BlankFamilyReadinessResponseDto,
  CatalogColorOptionDto,
  CatalogFamilyBasePriceDto,
  CatalogSearchFamilyPreviewDto,
  CatalogSearchResponseDto,
  HydrateCatalogFamiliesResponseDto,
  HydratedCatalogFamilySummaryDto,
  ProviderCatalogAttributeDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
  ProviderId,
} from '@cilqe/generated-types';
import { LayoutGrid, List } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataTableColumnConfig } from '@/components/ui/data-table';
import {
  ProductFamilyVisual,
  resolveSwatchHex,
} from '@/components/ProductFamilyVisual';

export interface RawProductsClientProps {
  readonly initialCountry?: string;
  readonly initialCurrency?: string;
}

const PRIORITY_ATTRIBUTES = [
  'ApparelManufacturer',
  'ApparelManufacturerSKU',
  'GarmentSubcategory',
  'GarmentCut',
  'GarmentQuality',
  'GarmentPrint',
  'GarmentColor',
  'GarmentSize',
  'MugSize',
  'MugMaterial',
  'PaperType',
  'UnifiedPaperFormat',
  'ProductStatus',
];

const PAGE_SIZE_OPTIONS = [12, 24] as const;

interface MarketOption {
  readonly id: string;
  readonly label: string;
  readonly country: string;
  readonly currency: string;
}

const MARKET_OPTIONS: readonly MarketOption[] = [
  { id: 'DE-EUR', label: 'DE · EUR', country: 'DE', currency: 'EUR' },
  { id: 'US-USD', label: 'US · USD', country: 'US', currency: 'USD' },
  { id: 'GB-GBP', label: 'GB · GBP', country: 'GB', currency: 'GBP' },
];

interface PodSourcingPreset {
  readonly id: string;
  readonly label: string;
  readonly catalogUid: string;
  readonly attributeFilters: Record<string, string[]>;
}

const POD_SOURCING_PRESETS: readonly PodSourcingPreset[] = [
  {
    id: 'organic-tees',
    label: 'Organic Tees (4-0)',
    catalogUid: 't-shirts',
    attributeFilters: {
      GarmentQuality: ['organic'],
      GarmentPrint: ['4-0'],
      ProductStatus: ['activated'],
    },
  },
  {
    id: 'classic-crew-tees',
    label: 'Classic Crewneck Tees',
    catalogUid: 't-shirts',
    attributeFilters: {
      GarmentQuality: ['classic'],
      GarmentSubcategory: ['crewneck'],
      GarmentPrint: ['4-0'],
      ProductStatus: ['activated'],
    },
  },
  {
    id: 'hoodies-front',
    label: 'Hoodies (4-0)',
    catalogUid: 'hoodies',
    attributeFilters: {
      GarmentPrint: ['4-0'],
      ProductStatus: ['activated'],
    },
  },
  {
    id: 'ceramic-mugs',
    label: 'Ceramic Mugs',
    catalogUid: 'mugs',
    attributeFilters: {
      ProductStatus: ['activated'],
    },
  },
  {
    id: 'matte-posters',
    label: 'Matte Posters',
    catalogUid: 'posters',
    attributeFilters: {
      ProductStatus: ['activated'],
    },
  },
];

function formatMoney(unitCostCents: number, currency: string): string {
  const amount = unitCostCents / 100;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function formatBasePriceBadge(basePrice: CatalogFamilyBasePriceDto): string {
  return `From ${formatMoney(basePrice.unitCostCents, basePrice.currency)}`;
}

function formatSizeRange(sizes: readonly string[]): string | null {
  if (sizes.length === 0) return null;
  if (sizes.length === 1) return sizes[0]!;
  return `${sizes[0]} – ${sizes[sizes.length - 1]}`;
}

function buildCleanedFilters(
  filters: Record<string, string[]>,
): Record<string, string[]> {
  const cleaned: Record<string, string[]> = {};
  for (const [k, vals] of Object.entries(filters)) {
    if (vals.length > 0) cleaned[k] = vals;
  }
  return cleaned;
}

export function RawProductsClient({
  initialCountry = 'DE',
  initialCurrency = 'EUR',
}: RawProductsClientProps) {
  const router = useRouter();
  const initialMarket =
    MARKET_OPTIONS.find(
      (m) => m.country === initialCountry && m.currency === initialCurrency,
    ) ?? MARKET_OPTIONS[0]!;

  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<ProviderId>('gelato');
  const [catalogs, setCatalogs] = useState<ProviderCatalogSummaryDto[]>([]);
  const [catalogListFilter, setCatalogListFilter] = useState('');
  const [selectedCatalogUid, setSelectedCatalogUid] = useState('t-shirts');
  const [catalogDetail, setCatalogDetail] =
    useState<ProviderCatalogDetailDto | null>(null);
  const [attributeFilters, setAttributeFilters] = useState<
    Record<string, string[]>
  >({
    ProductStatus: ['activated'],
  });
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [selectedMarketId, setSelectedMarketId] = useState<string>(initialMarket.id);
  const [catalogLimit, setCatalogLimit] = useState<number>(12);
  const [catalogOffset, setCatalogOffset] = useState<number>(0);

  const [catalogLoading, setCatalogLoading] = useState(true);
  const [searchResult, setSearchResult] =
    useState<CatalogSearchResponseDto | null>(null);
  const [hydratedByKey, setHydratedByKey] = useState<
    Record<string, HydratedCatalogFamilySummaryDto>
  >({});
  const [hydratingKeys, setHydratingKeys] = useState<Record<string, boolean>>({});
  const [activeSwatchByFamily, setActiveSwatchByFamily] = useState<
    Record<string, CatalogColorOptionDto>
  >({});
  const [readinessByFamily, setReadinessByFamily] = useState<
    Record<string, BlankFamilyReadinessItemDto>
  >({});
  const [photorealOnly, setPhotorealOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const hydratedByKeyRef = useRef(hydratedByKey);
  hydratedByKeyRef.current = hydratedByKey;

  const selectedMarket =
    MARKET_OPTIONS.find((m) => m.id === selectedMarketId) ?? MARKET_OPTIONS[0]!;

  // Load catalogs list
  useEffect(() => {
    let cancelled = false;
    async function loadCatalogs() {
      const res = await fetch(`/api/catalog/providers/${provider}/catalogs`, {
        cache: 'no-store',
      });
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as {
        items?: ProviderCatalogSummaryDto[];
      };
      const list = data.items ?? [];
      if (!cancelled) {
        setCatalogs(list);
        if (
          list.length > 0 &&
          !list.some((c) => c.catalogUid === selectedCatalogUid)
        ) {
          setSelectedCatalogUid(list[0]!.catalogUid);
        }
      }
    }
    void loadCatalogs();
    return () => {
      cancelled = true;
    };
  }, [provider, selectedCatalogUid]);

  // Load attribute schema for active catalog
  useEffect(() => {
    if (!selectedCatalogUid) return;
    let cancelled = false;
    async function loadDetail() {
      const res = await fetch(
        `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(selectedCatalogUid)}`,
        { cache: 'no-store' },
      );
      if (!res.ok || cancelled) {
        if (!cancelled) setCatalogDetail(null);
        return;
      }
      const detail = (await res.json()) as ProviderCatalogDetailDto;
      if (!cancelled) {
        setCatalogDetail(detail);
      }
    }
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [provider, selectedCatalogUid]);

  // Auto-load paginated catalog search results
  useEffect(() => {
    if (!selectedCatalogUid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setError(null);
      setCatalogLoading(true);
      try {
        const res = await fetch(
          `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(selectedCatalogUid)}/search`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              attributeFilters: buildCleanedFilters(attributeFilters),
              limit: catalogLimit,
              offset: catalogOffset,
            }),
          },
        );
        const body = (await res.json().catch(() => ({}))) as
          | (CatalogSearchResponseDto & { message?: string })
          | { message?: string };
        if (!res.ok) {
          if (!controller.signal.aborted) {
            setError(
              ('message' in body && body.message) ||
                'Failed to load supplier catalog products.',
            );
          }
          return;
        }
        if (!controller.signal.aborted) {
          setSearchResult(body as CatalogSearchResponseDto);
        }
      } catch (err) {
        if ((err as { name?: string }).name !== 'AbortError') {
          setError('Network error while loading supplier catalog.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setCatalogLoading(false);
        }
      }
    }, 100);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [provider, selectedCatalogUid, attributeFilters, catalogLimit, catalogOffset]);

  // Progressive background hydration of full variant counts, colors, sizes & representative base prices
  useEffect(() => {
    if (!searchResult || searchResult.families.length === 0) {
      return;
    }

    const marketKey = selectedMarket.id;
    const catalogUid = searchResult.catalogUid;
    const missing = searchResult.families.filter(
      (fam) =>
        fam.sampleProductUids.length > 0 &&
        !hydratedByKeyRef.current[`${fam.familyKey}::${marketKey}`],
    );
    if (missing.length === 0) return;

    const controller = new AbortController();
    const nextHydrating: Record<string, boolean> = {};
    for (const fam of missing) {
      nextHydrating[`${fam.familyKey}::${marketKey}`] = true;
    }
    setHydratingKeys((prev) => ({ ...prev, ...nextHydrating }));

    async function hydrateMissing() {
      const chunkSize = 6;
      for (let i = 0; i < missing.length; i += chunkSize) {
        if (controller.signal.aborted) return;
        const batch = missing.slice(i, i + chunkSize);
        try {
          const res = await fetch(
            `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(catalogUid)}/hydrate-families`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                country: selectedMarket.country,
                currency: selectedMarket.currency,
                families: batch.map((fam) => ({
                  familyKey: fam.familyKey,
                  familyAttributes: fam.familyAttributes,
                  sampleProductUid: fam.sampleProductUids[0]!,
                })),
              }),
            },
          );
          if (!res.ok || controller.signal.aborted) continue;
          const body = (await res.json()) as HydrateCatalogFamiliesResponseDto;
          setHydratedByKey((prev) => {
            const updated = { ...prev };
            for (const summary of body.summaries) {
              updated[`${summary.familyKey}::${marketKey}`] = summary;
            }
            return updated;
          });
        } catch {
          // Best-effort progressive hydration
        } finally {
          if (!controller.signal.aborted) {
            setHydratingKeys((prev) => {
              const updated = { ...prev };
              for (const fam of batch) {
                delete updated[`${fam.familyKey}::${marketKey}`];
              }
              return updated;
            });
          }
        }
      }
    }

    void hydrateMissing();
    return () => {
      controller.abort();
      setHydratingKeys({});
    };
  }, [provider, searchResult, selectedMarket]);

  // Fetch Blank Readiness status for visible families
  useEffect(() => {
    const families = searchResult?.families ?? [];
    if (families.length === 0) {
      setReadinessByFamily({});
      return;
    }

    const controller = new AbortController();
    async function loadReadiness() {
      try {
        const res = await fetch('/api/creative/studio-bases/readiness', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            families: families.map((fam) => {
              const hydrated = hydratedByKeyRef.current[`${fam.familyKey}::${selectedMarket.id}`];
              const colorOpts = hydrated?.colorOptions ?? fam.colorOptions;
              return {
                blankFamilyKey: fam.familyKey,
                category: fam.inferredCategory,
                views: ['front'],
                colors: colorOpts.map((c) => ({
                  colorHex: resolveSwatchHex(c.name, c.hex),
                  colorName: c.name,
                })),
              };
            }),
          }),
        });
        if (!res.ok || controller.signal.aborted) return;
        const data = (await res.json()) as BlankFamilyReadinessResponseDto;
        const map: Record<string, BlankFamilyReadinessItemDto> = {};
        for (const item of data.items) {
          map[item.blankFamilyKey] = item;
        }
        setReadinessByFamily(map);
      } catch {
        // Best-effort readiness lookup
      }
    }
    void loadReadiness();
    return () => {
      controller.abort();
    };
  }, [searchResult, selectedMarket.id, hydratedByKey]);

  const visibleCatalogs = useMemo(() => {
    const q = catalogListFilter.trim().toLowerCase();
    if (!q) return catalogs;
    return catalogs.filter(
      (c) =>
        c.catalogUid.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q),
    );
  }, [catalogs, catalogListFilter]);

  const displayedAttributes = useMemo<ProviderCatalogAttributeDto[]>(() => {
    if (!catalogDetail) return [];
    const byUid = new Map(
      catalogDetail.attributes.map((a) => [a.attributeUid, a]),
    );
    const ordered: ProviderCatalogAttributeDto[] = [];
    for (const uid of PRIORITY_ATTRIBUTES) {
      const attr = byUid.get(uid);
      if (attr && attr.values.length > 0) ordered.push(attr);
    }
    for (const attr of catalogDetail.attributes) {
      if (
        !PRIORITY_ATTRIBUTES.includes(attr.attributeUid) &&
        attr.values.length > 0 &&
        ordered.length < 8
      ) {
        ordered.push(attr);
      }
    }
    return ordered.slice(0, 8);
  }, [catalogDetail]);

  function handleSelectCatalog(nextCatalogUid: string) {
    setActivePresetId(null);
    setSelectedCatalogUid(nextCatalogUid);
    setAttributeFilters({ ProductStatus: ['activated'] });
    setCatalogOffset(0);
  }

  function handleApplyPreset(preset: PodSourcingPreset) {
    setError(null);
    setActivePresetId(preset.id);
    setSelectedCatalogUid(preset.catalogUid);
    setAttributeFilters({ ...preset.attributeFilters });
    setCatalogOffset(0);
  }

  function handleResetFilters() {
    setError(null);
    setActivePresetId(null);
    setAttributeFilters({ ProductStatus: ['activated'] });
    setCatalogOffset(0);
  }

  function handleAttributeChange(attributeUid: string, valueUid: string) {
    setActivePresetId(null);
    setAttributeFilters((prev) => {
      const next = { ...prev };
      if (!valueUid) {
        delete next[attributeUid];
      } else {
        next[attributeUid] = [valueUid];
      }
      return next;
    });
    setCatalogOffset(0);
  }

  function buildDetailHref(family: CatalogSearchFamilyPreviewDto): string {
    return (
      `/raw-products/${encodeURIComponent(provider)}/${encodeURIComponent(family.catalogUid)}/${encodeURIComponent(family.familyKey)}` +
      `?country=${encodeURIComponent(selectedMarket.country)}&currency=${encodeURIComponent(selectedMarket.currency)}`
    );
  }

  function persistFamilyAttrsHint(family: CatalogSearchFamilyPreviewDto) {
    try {
      sessionStorage.setItem(
        `cilqe:family-attrs:${provider}:${family.catalogUid}:${family.familyKey}`,
        JSON.stringify(family.familyAttributes),
      );
    } catch {
      // ignore storage quota errors
    }
  }

  function handleInspectFamily(family: CatalogSearchFamilyPreviewDto) {
    persistFamilyAttrsHint(family);
    router.push(buildDetailHref(family));
  }

  const rawCatalogPageFamilies = searchResult?.families ?? [];
  const catalogPageFamilies = useMemo(() => {
    if (!photorealOnly) return rawCatalogPageFamilies;
    return rawCatalogPageFamilies.filter(
      (fam) => readinessByFamily[fam.familyKey]?.status === 'PHOTOREAL_READY',
    );
  }, [photorealOnly, rawCatalogPageFamilies, readinessByFamily]);
  const catalogTotalEstimated = searchResult?.totalEstimated ?? 0;
  const catalogTotalFamilies = searchResult?.totalFamilies ?? null;
  const catalogRangeStart =
    catalogPageFamilies.length > 0 ? catalogOffset + 1 : 0;
  const catalogRangeEnd = catalogOffset + catalogPageFamilies.length;
  const catalogCurrentPage = Math.floor(catalogOffset / catalogLimit) + 1;
  const catalogTotalPages =
    catalogTotalFamilies !== null
      ? Math.max(1, Math.ceil(catalogTotalFamilies / catalogLimit))
      : null;

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-800 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      ) : null}

      <section data-testid="supplier-catalog-panel" className="space-y-5">
        {/* Compact Filter Bar */}
        <div
          data-testid="catalog-filter-bar"
          className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              data-testid="pod-sourcing-presets"
              className="flex flex-wrap items-center gap-2"
            >
              <span className="text-xs font-medium text-slate-400">
                POD Presets:
              </span>
              {POD_SOURCING_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    activePresetId === preset.id
                      ? 'border border-emerald-400 bg-emerald-600 text-white'
                      : 'border border-emerald-800/70 bg-emerald-950/40 text-emerald-300 hover:border-emerald-600 hover:bg-emerald-900/40'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              Reset Filters
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Provider
                <select
                  value={provider}
                  onChange={(e) => {
                    setProvider(e.target.value as ProviderId);
                    setCatalogOffset(0);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white"
                >
                  <option value="gelato">Gelato</option>
                </select>
              </label>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Filter Catalog List
                <input
                  type="text"
                  value={catalogListFilter}
                  onChange={(e) => setCatalogListFilter(e.target.value)}
                  placeholder="e.g. t-shirts, mugs"
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white placeholder-slate-500"
                />
              </label>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Catalog ({visibleCatalogs.length} available)
                <select
                  value={selectedCatalogUid}
                  onChange={(e) => handleSelectCatalog(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white"
                >
                  {visibleCatalogs.length === 0 ? (
                    <option value={selectedCatalogUid}>
                      {selectedCatalogUid}
                    </option>
                  ) : (
                    visibleCatalogs.map((c) => (
                      <option key={c.catalogUid} value={c.catalogUid}>
                        {c.title} ({c.catalogUid})
                      </option>
                    ))
                  )}
                </select>
              </label>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Market Base Price
                <select
                  value={selectedMarketId}
                  onChange={(e) => setSelectedMarketId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white"
                >
                  {MARKET_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Per Page
                <select
                  aria-label="Per Page"
                  value={catalogLimit}
                  onChange={(e) => {
                    setCatalogLimit(Number(e.target.value));
                    setCatalogOffset(0);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size} products / page
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {displayedAttributes.length > 0 ? (
            <div className="grid gap-3 rounded-lg border border-slate-800/80 bg-slate-950/60 p-3 md:grid-cols-4">
              {displayedAttributes.map((attr) => (
                <label
                  key={attr.attributeUid}
                  className="block text-xs text-slate-400"
                >
                  {attr.title}
                  <select
                    value={attributeFilters[attr.attributeUid]?.[0] ?? ''}
                    onChange={(e) =>
                      handleAttributeChange(attr.attributeUid, e.target.value)
                    }
                    className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200"
                  >
                    <option value="">All ({attr.values.length})</option>
                    {attr.values.map((v) => (
                      <option key={v.valueUid} value={v.valueUid}>
                        {v.title}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          ) : null}
        </div>

        {/* Summary Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <span data-testid="catalog-results-summary">
            {catalogLoading
              ? `Loading ${selectedCatalogUid} catalog...`
              : catalogTotalFamilies !== null
                ? `Showing products ${catalogRangeStart}–${catalogRangeEnd} of ${catalogTotalFamilies} (${catalogTotalEstimated.toLocaleString()} active SKUs)`
                : `Showing products ${catalogRangeStart}–${catalogRangeEnd} (${catalogTotalEstimated.toLocaleString()} active SKUs matching)`}
          </span>
          <span className="flex flex-wrap items-center gap-3 text-slate-400">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
              <input
                type="checkbox"
                checked={photorealOnly}
                onChange={(e) => setPhotorealOnly(e.target.checked)}
              />
              <span>Photoreal Ready Only</span>
            </label>
            <div
              role="group"
              aria-label="Catalog view mode"
              className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5"
            >
              <Button
                type="button"
                variant={viewMode === 'cards' ? 'default' : 'ghost'}
                size="sm"
                data-testid="raw-products-view-cards"
                aria-pressed={viewMode === 'cards'}
                onClick={() => setViewMode('cards')}
                className="h-7 gap-1 px-2"
              >
                <LayoutGrid className="size-3.5" aria-hidden="true" />
                <span>Cards</span>
              </Button>
              <Button
                type="button"
                variant={viewMode === 'table' ? 'default' : 'ghost'}
                size="sm"
                data-testid="raw-products-view-table"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className="h-7 gap-1 px-2"
              >
                <List className="size-3.5" aria-hidden="true" />
                <span>Table</span>
              </Button>
            </div>
            <span>
              {catalogTotalPages !== null
                ? `Page ${catalogCurrentPage} of ${catalogTotalPages}`
                : `Page ${catalogCurrentPage}`}
            </span>
          </span>
        </div>

        {/* Live Grouped Product Families Grid or Table */}
        {catalogLoading && catalogPageFamilies.length === 0 ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="h-80 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50"
              />
            ))}
          </div>
        ) : catalogPageFamilies.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
            <p className="text-sm text-slate-300">
              No supplier products matched the current filters.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-3 rounded border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              Reset Filters
            </button>
          </div>
        ) : viewMode === 'table' ? (
          <DataTable
            data={catalogPageFamilies}
            getRowId={(fam) => fam.familyKey}
            containerTestId="catalog-product-grid"
            rowTestId="catalog-family-card"
            initialPageSize={20}
            columns={
              [
                {
                  id: 'family',
                  label: 'Family',
                  accessorFn: (fam) => fam.familyTitle,
                  enableHiding: false,
                  cell: (fam) => (
                    <div className="min-w-52">
                      <Link
                        href={buildDetailHref(fam)}
                        onClick={() => persistFamilyAttrsHint(fam)}
                        className="font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {fam.familyTitle}
                      </Link>
                      {fam.fabricSummary ? (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {hydratedByKey[`${fam.familyKey}::${selectedMarket.id}`]?.fabricSummary ??
                            fam.fabricSummary}
                        </p>
                      ) : null}
                    </div>
                  ),
                },
                {
                  id: 'brand',
                  label: 'Brand',
                  accessorFn: (fam) => fam.brand ?? 'Live Supplier Blank',
                  cell: (fam) => (
                    <span className="text-xs text-muted-foreground">
                      {fam.brand ?? 'Live Supplier Blank'}
                    </span>
                  ),
                },
                {
                  id: 'category',
                  label: 'Category',
                  accessorFn: (fam) => fam.inferredCategory,
                  cell: (fam) => (
                    <Badge variant="outline" className="uppercase">
                      {fam.inferredCategory}
                    </Badge>
                  ),
                },
                {
                  id: 'variants',
                  label: 'Variants',
                  accessorFn: (fam) =>
                    hydratedByKey[`${fam.familyKey}::${selectedMarket.id}`]?.variantCount ??
                    fam.variantCount,
                  cell: (fam) => {
                    const count =
                      hydratedByKey[`${fam.familyKey}::${selectedMarket.id}`]?.variantCount ??
                      fam.variantCount;
                    return (
                      <span
                        data-testid="catalog-variant-summary"
                        className="font-mono text-xs text-foreground"
                      >
                        {count} {count === 1 ? 'variant' : 'variants'}
                      </span>
                    );
                  },
                },
                {
                  id: 'basePrice',
                  label: 'Base Price',
                  accessorFn: (fam) =>
                    hydratedByKey[`${fam.familyKey}::${selectedMarket.id}`]?.basePrice
                      ?.unitCostCents ??
                    fam.basePrice?.unitCostCents ??
                    Number.MAX_SAFE_INTEGER,
                  cell: (fam) => {
                    const price =
                      hydratedByKey[`${fam.familyKey}::${selectedMarket.id}`]?.basePrice ??
                      fam.basePrice;
                    return (
                      <span data-testid="catalog-base-price" className="font-mono text-xs">
                        {price
                          ? formatBasePriceBadge(price)
                          : `Unavailable (${selectedMarket.country})`}
                      </span>
                    );
                  },
                },
                {
                  id: 'readiness',
                  label: 'Blank Readiness',
                  accessorFn: (fam) => readinessByFamily[fam.familyKey]?.status ?? 'SVG_FALLBACK',
                  cell: (fam) => {
                    const status = readinessByFamily[fam.familyKey]?.status ?? 'SVG_FALLBACK';
                    return (
                      <Badge
                        data-testid="blank-readiness-badge"
                        variant={
                          status === 'PHOTOREAL_READY'
                            ? 'success'
                            : status === 'PARTIAL'
                              ? 'warning'
                              : 'secondary'
                        }
                      >
                        {status === 'PHOTOREAL_READY'
                          ? 'Photoreal Ready'
                          : status === 'PARTIAL'
                            ? 'Partial'
                            : 'SVG Fallback'}
                      </Badge>
                    );
                  },
                },
                {
                  id: 'actions',
                  label: 'Actions',
                  enableSorting: false,
                  enableHiding: false,
                  cell: (fam) => (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleInspectFamily(fam)}
                    >
                      Inspect &amp; Configure →
                    </Button>
                  ),
                },
              ] satisfies DataTableColumnConfig<CatalogSearchFamilyPreviewDto>[]
            }
          />
        ) : (
          <div
            data-testid="catalog-product-grid"
            className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {catalogPageFamilies.map((fam) => {
              const cacheKey = `${fam.familyKey}::${selectedMarket.id}`;
              const hydrated = hydratedByKey[cacheKey];
              const isHydrating = Boolean(hydratingKeys[cacheKey]);

              const isExact = hydrated?.isExactSummary ?? fam.isExactSummary;
              const displayVariantCount =
                hydrated?.variantCount ?? fam.variantCount;
              const displayColors =
                hydrated?.colorOptions ?? fam.colorOptions;
              const displaySizes = hydrated?.sizeOptions ?? fam.sizeOptions;
              const displayFabric =
                hydrated?.fabricSummary ?? fam.fabricSummary;
              const displayBasePrice = hydrated?.basePrice ?? fam.basePrice;

              const activeSwatch =
                activeSwatchByFamily[fam.familyKey] ??
                displayColors[0] ??
                null;
              const sizeRange = formatSizeRange(displaySizes);
              const detailHref = buildDetailHref(fam);
              const readiness = readinessByFamily[fam.familyKey];
              const readinessStatus = readiness?.status ?? 'SVG_FALLBACK';
              const calibrateHref =
                `/studio/blanks?blankFamilyKey=${encodeURIComponent(fam.familyKey)}` +
                `&category=${encodeURIComponent(fam.inferredCategory)}` +
                `&title=${encodeURIComponent(fam.familyTitle)}`;

              return (
                <article
                  key={fam.familyKey}
                  data-testid="catalog-family-card"
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70 shadow-sm transition hover:border-emerald-700/60"
                >
                  <Link
                    href={detailHref}
                    onClick={() => persistFamilyAttrsHint(fam)}
                    className="block"
                  >
                    <ProductFamilyVisual
                      category={fam.inferredCategory}
                      provider={provider}
                      catalogUid={fam.catalogUid}
                      title={fam.familyTitle}
                      previewImageUrl={fam.previewImageUrl}
                      activeColorHex={
                        activeSwatch?.hex ?? fam.colorSwatches[0] ?? null
                      }
                      activeColorName={activeSwatch?.name ?? null}
                      printPlacementLabel={fam.printPlacementLabel}
                    />
                  </Link>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400/90">
                          {fam.brand ?? 'Live Supplier Blank'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            data-testid="blank-readiness-badge"
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              readinessStatus === 'PHOTOREAL_READY'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : readinessStatus === 'PARTIAL'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {readinessStatus === 'PHOTOREAL_READY'
                              ? 'Photoreal Ready'
                              : readinessStatus === 'PARTIAL'
                                ? 'Partial'
                                : 'SVG Fallback'}
                          </span>
                          <Link
                            href={calibrateHref}
                            className="text-[10px] font-medium text-slate-400 underline hover:text-emerald-300"
                          >
                            Calibrate
                          </Link>
                        </div>
                      </div>

                      <Link
                        href={detailHref}
                        onClick={() => persistFamilyAttrsHint(fam)}
                        className="block"
                      >
                        <h3 className="line-clamp-2 text-base font-semibold leading-snug text-white transition hover:text-emerald-300">
                          {fam.familyTitle}
                        </h3>
                      </Link>

                      {displayFabric ? (
                        <p className="line-clamp-1 text-xs text-slate-400">
                          {displayFabric}
                        </p>
                      ) : null}

                      {/* Interactive Color Swatches */}
                      {displayColors.length > 0 ? (
                        <div
                          data-testid="catalog-color-swatches"
                          className="flex flex-wrap items-center gap-1.5 pt-0.5"
                        >
                          {displayColors.slice(0, 8).map((color) => {
                            const swatchHex = resolveSwatchHex(
                              color.name,
                              color.hex,
                            );
                            const isActive =
                              activeSwatch?.name.toLowerCase() ===
                              color.name.toLowerCase();
                            return (
                              <button
                                key={color.name}
                                type="button"
                                title={color.name}
                                aria-label={`Preview color ${color.name}`}
                                onMouseEnter={() =>
                                  setActiveSwatchByFamily((prev) => ({
                                    ...prev,
                                    [fam.familyKey]: color,
                                  }))
                                }
                                onClick={() =>
                                  setActiveSwatchByFamily((prev) => ({
                                    ...prev,
                                    [fam.familyKey]: color,
                                  }))
                                }
                                className={`h-4 w-4 rounded-full border transition ${
                                  isActive
                                    ? 'scale-110 border-white ring-2 ring-emerald-400/80'
                                    : 'border-slate-600 hover:scale-110 hover:border-slate-300'
                                }`}
                                style={{ backgroundColor: swatchHex }}
                              />
                            );
                          })}
                          {displayColors.length > 8 ? (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                              +{displayColors.length - 8}
                            </span>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Exact Variant / Color / Size Summary */}
                      <div
                        data-testid="catalog-variant-summary"
                        className="pt-0.5 text-xs text-slate-300"
                      >
                        {!isExact && isHydrating ? (
                          <span className="inline-block h-3.5 w-44 animate-pulse rounded bg-slate-800 align-middle" />
                        ) : (
                          <span>
                            {displayVariantCount}{' '}
                            {displayVariantCount === 1
                              ? 'variant'
                              : 'variants'}
                            {displayColors.length > 0
                              ? ` · ${displayColors.length} ${displayColors.length === 1 ? 'color' : 'colors'}`
                              : ''}
                            {sizeRange ? ` · ${sizeRange}` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Price + Primary CTA Footer */}
                    <div className="mt-4 flex items-end justify-between gap-3 border-t border-slate-800/80 pt-3">
                      <div data-testid="catalog-base-price">
                        {!isExact && isHydrating ? (
                          <div className="space-y-1">
                            <span className="block h-4 w-24 animate-pulse rounded bg-slate-800" />
                            <span className="block h-2.5 w-16 animate-pulse rounded bg-slate-800/70" />
                          </div>
                        ) : displayBasePrice ? (
                          <>
                            <p className="text-sm font-bold text-white">
                              {formatBasePriceBadge(displayBasePrice)}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {displayBasePrice.country} · excl. shipping
                            </p>
                          </>
                        ) : (
                          <p className="text-xs text-slate-400">
                            Price unavailable ({selectedMarket.country}/
                            {selectedMarket.currency})
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleInspectFamily(fam)}
                        className="shrink-0 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                      >
                        Inspect &amp; Configure →
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Supplier Catalog Pagination */}
        <div
          data-testid="catalog-pagination"
          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3 text-xs text-slate-300"
        >
          <span>
            Products {catalogRangeStart}–{catalogRangeEnd}
            {catalogTotalFamilies !== null ? ` of ${catalogTotalFamilies}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={catalogOffset === 0 || catalogLoading}
              onClick={() =>
                setCatalogOffset((prev) => Math.max(0, prev - catalogLimit))
              }
              className="rounded border border-slate-700 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!searchResult?.hasMore || catalogLoading}
              onClick={() =>
                setCatalogOffset(
                  (prev) => prev + Math.max(1, catalogPageFamilies.length),
                )
              }
              className="rounded border border-slate-700 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

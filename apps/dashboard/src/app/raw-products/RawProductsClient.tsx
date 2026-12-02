'use client';

import type {
  BlankCategory,
  CatalogColorOptionDto,
  CatalogFamilyBasePriceDto,
  CatalogSearchFamilyPreviewDto,
  CatalogSearchResponseDto,
  HydrateCatalogFamiliesResponseDto,
  HydratedCatalogFamilySummaryDto,
  PaginatedRawProductFamiliesResponseDto,
  ProviderCatalogAttributeDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
  ProviderId,
  RawProductFamilyBasePriceSummaryDto,
  RawProductFamilyDto,
  RawProductFamilyStatus,
  RawProductIngestionRunDto,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ProductFamilyVisual,
  resolveSwatchHex,
} from '@/components/ProductFamilyVisual';

export interface RawProductsClientProps {
  readonly initialFamilies: RawProductFamilyDto[];
  readonly initialTotal: number;
  readonly initialHasMore: boolean;
  readonly userRoles: readonly Role[];
}

const STATUS_TABS: ReadonlyArray<'ALL' | RawProductFamilyStatus> = [
  'ALL',
  'IMPORTED',
  'SHORTLISTED',
  'ARCHIVED',
];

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
const SAVED_PAGE_LIMIT = 12;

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

const STATUS_BADGE: Record<RawProductFamilyStatus, string> = {
  IMPORTED: 'border-sky-700 bg-sky-950/60 text-sky-300',
  SHORTLISTED: 'border-emerald-700 bg-emerald-950/60 text-emerald-300',
  ARCHIVED: 'border-slate-700 bg-slate-800 text-slate-400',
};

function inferSavedCategory(catalogUid: string): BlankCategory {
  const lower = catalogUid.toLowerCase();
  if (lower.includes('hoodie') || lower.includes('sweatshirt')) return 'hoodie';
  if (lower.includes('mug') || lower.includes('drink')) return 'mug';
  if (lower.includes('poster') || lower.includes('print') || lower.includes('canvas')) {
    return 'poster';
  }
  if (lower.includes('tote') || lower.includes('bag')) return 'tote';
  if (lower.includes('phone')) return 'phone-case';
  if (lower.includes('pillow') || lower.includes('cushion')) return 'pillow';
  if (lower.includes('t-shirt') || lower.includes('shirt') || lower.includes('polo')) {
    return 't-shirt';
  }
  return 'uncategorized';
}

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

function formatSavedPrice(
  summaries: readonly RawProductFamilyBasePriceSummaryDto[],
): { headline: string; detail: string } {
  const first = summaries[0];
  if (!first || first.minUnitCostCents === null) {
    return { headline: 'Price not fetched', detail: 'Enrich inside Curate' };
  }
  const headline = `From ${formatMoney(first.minUnitCostCents, first.currency)}`;
  return {
    headline,
    detail: `${first.country} · ${first.pricedVariantCount}/${first.totalVariantCount} priced`,
  };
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

function normalizeFamiliesMap(
  items: readonly RawProductFamilyDto[],
): Record<string, RawProductFamilyDto> {
  const next: Record<string, RawProductFamilyDto> = {};
  for (const f of items) {
    next[f.externalFamilyKey] = f;
  }
  return next;
}

export function RawProductsClient({
  initialFamilies,
  initialTotal,
  initialHasMore,
  userRoles,
}: RawProductsClientProps) {
  const canOperate =
    userRoles.includes('operator') || userRoles.includes('admin');
  const isAdmin = userRoles.includes('admin');

  const [activeTab, setActiveTab] = useState<'catalog' | 'saved'>('catalog');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    familyId?: string;
  } | null>(null);

  // Saved products state (paginated & server-filtered)
  const [savedFamilies, setSavedFamilies] = useState<RawProductFamilyDto[]>(
    initialFamilies,
  );
  const [savedTotal, setSavedTotal] = useState(initialTotal);
  const [savedHasMore, setSavedHasMore] = useState(initialHasMore);
  const [savedOffset, setSavedOffset] = useState(0);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedStatusFilter, setSavedStatusFilter] = useState<
    'ALL' | RawProductFamilyStatus
  >('ALL');
  const [savedCatalogFilter, setSavedCatalogFilter] = useState<string>('ALL');
  const [savedSearchInput, setSavedSearchInput] = useState('');
  const [debouncedSavedSearch, setDebouncedSavedSearch] = useState('');
  const [updatingFamilyId, setUpdatingFamilyId] = useState<string | null>(null);

  const [savedByFamilyKey, setSavedByFamilyKey] = useState<
    Record<string, RawProductFamilyDto>
  >(() => normalizeFamiliesMap(initialFamilies));

  // Supplier catalog browser state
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
  const [selectedMarketId, setSelectedMarketId] = useState<string>(
    MARKET_OPTIONS[0]!.id,
  );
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
  const [selectingFamilyKey, setSelectingFamilyKey] = useState<string | null>(
    null,
  );

  const didMountSavedRef = useRef(false);
  const hydratedByKeyRef = useRef(hydratedByKey);
  hydratedByKeyRef.current = hydratedByKey;

  const selectedMarket =
    MARKET_OPTIONS.find((m) => m.id === selectedMarketId) ?? MARKET_OPTIONS[0]!;

  // Debounce Saved Products search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSavedSearch(savedSearchInput.trim());
      setSavedOffset(0);
    }, 200);
    return () => clearTimeout(timer);
  }, [savedSearchInput]);

  async function fetchSavedPage(options?: {
    offset?: number;
    status?: 'ALL' | RawProductFamilyStatus;
    catalogUid?: string;
    search?: string;
  }) {
    const targetOffset = options?.offset ?? savedOffset;
    const targetStatus = options?.status ?? savedStatusFilter;
    const targetCatalog = options?.catalogUid ?? savedCatalogFilter;
    const targetSearch = options?.search ?? debouncedSavedSearch;

    const params = new URLSearchParams({
      limit: String(SAVED_PAGE_LIMIT),
      offset: String(targetOffset),
    });
    if (targetStatus !== 'ALL') params.set('status', targetStatus);
    if (targetCatalog !== 'ALL') params.set('catalogUid', targetCatalog);
    if (targetSearch) params.set('search', targetSearch);

    setSavedLoading(true);
    try {
      const res = await fetch(
        `/api/catalog/raw-product-families?${params.toString()}`,
        { cache: 'no-store' },
      );
      if (!res.ok) return;
      const body =
        (await res.json()) as PaginatedRawProductFamiliesResponseDto;
      setSavedFamilies(body.items);
      setSavedTotal(body.total);
      setSavedHasMore(body.hasMore);
      setSavedByFamilyKey((prev) => ({
        ...prev,
        ...normalizeFamiliesMap(body.items),
      }));
    } finally {
      setSavedLoading(false);
    }
  }

  useEffect(() => {
    if (!didMountSavedRef.current) {
      didMountSavedRef.current = true;
      return;
    }
    void fetchSavedPage({
      offset: savedOffset,
      status: savedStatusFilter,
      catalogUid: savedCatalogFilter,
      search: debouncedSavedSearch,
    });
  }, [savedOffset, savedStatusFilter, savedCatalogFilter, debouncedSavedSearch]);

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
    if (activeTab !== 'catalog' || !selectedCatalogUid) return;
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
  }, [
    activeTab,
    provider,
    selectedCatalogUid,
    attributeFilters,
    catalogLimit,
    catalogOffset,
  ]);

  // Progressive background hydration of full variant counts, colors, sizes & representative base prices
  useEffect(() => {
    if (
      activeTab !== 'catalog' ||
      !searchResult ||
      searchResult.families.length === 0
    ) {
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
  }, [activeTab, provider, searchResult, selectedMarket]);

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

  const savedCatalogOptions = useMemo(() => {
    const set = new Set<string>(['t-shirts', 'hoodies', 'mugs', 'posters']);
    for (const f of savedFamilies) set.add(f.catalogUid);
    return Array.from(set).sort();
  }, [savedFamilies]);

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

  async function waitForRunCompletion(
    runId: string,
  ): Promise<RawProductIngestionRunDto | null> {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await new Promise((r) => setTimeout(r, 400));
      const res = await fetch(
        `/api/catalog/raw-product-runs/${encodeURIComponent(runId)}`,
        { cache: 'no-store' },
      );
      if (!res.ok) continue;
      const run = (await res.json()) as RawProductIngestionRunDto;
      if (run.status !== 'PENDING' && run.status !== 'RUNNING') {
        return run;
      }
    }
    return null;
  }

  async function handleSelectProductFamily(
    family: CatalogSearchFamilyPreviewDto,
  ) {
    setError(null);
    setToast(null);
    setSelectingFamilyKey(family.familyKey);
    try {
      const familyAttrFilters: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(family.familyAttributes)) {
        if (v) familyAttrFilters[k] = [v];
      }

      const payload =
        Object.keys(familyAttrFilters).length > 0
          ? {
              mode: 'catalog_filter' as const,
              catalogUid: family.catalogUid,
              attributeFilters: {
                ...familyAttrFilters,
                ProductStatus: ['activated'],
              },
              limit: 100,
              offset: 0,
              country: selectedMarket.country,
              currency: selectedMarket.currency,
              fetchBasePrice: true,
            }
          : {
              mode: 'product_uids' as const,
              productUids: family.sampleProductUids,
              country: selectedMarket.country,
              currency: selectedMarket.currency,
              fetchBasePrice: true,
            };

      const res = await fetch(
        `/api/catalog/providers/${provider}/ingest-raw-products`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': `raw-sel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          },
          body: JSON.stringify(payload),
        },
      );

      const body = (await res.json().catch(() => ({}))) as
        | RawProductIngestionRunDto
        | { message?: string };

      if (!res.ok) {
        setError(
          ('message' in body && body.message) ||
            'Failed to select product family.',
        );
        return;
      }

      let finalRun = body as RawProductIngestionRunDto;
      if (finalRun.status === 'PENDING' || finalRun.status === 'RUNNING') {
        const completed = await waitForRunCompletion(finalRun.runId);
        if (completed) finalRun = completed;
      }

      if (finalRun.status === 'FAILED') {
        setError(
          finalRun.items[0]?.errorMessage ??
            'Could not save selected product family.',
        );
        return;
      }

      const lookupRes = await fetch(
        `/api/catalog/raw-product-families?catalogUid=${encodeURIComponent(family.catalogUid)}&limit=100&offset=0`,
        { cache: 'no-store' },
      );
      let matchedSaved: RawProductFamilyDto | undefined;
      if (lookupRes.ok) {
        const lookupBody =
          (await lookupRes.json()) as PaginatedRawProductFamiliesResponseDto;
        setSavedByFamilyKey((prev) => ({
          ...prev,
          ...normalizeFamiliesMap(lookupBody.items),
        }));
        matchedSaved = lookupBody.items.find(
          (item) => item.externalFamilyKey === family.familyKey,
        );
      }

      await fetchSavedPage();
      setToast({
        message: `Saved "${matchedSaved?.name ?? family.familyTitle}" (${selectedMarket.country}/${selectedMarket.currency}).`,
        ...(matchedSaved ? { familyId: matchedSaved.id } : {}),
      });
    } catch {
      setError('Network error while selecting product family.');
    } finally {
      setSelectingFamilyKey(null);
    }
  }

  async function handleStatusChange(
    family: RawProductFamilyDto,
    nextStatus: RawProductFamilyStatus,
  ) {
    setError(null);
    setUpdatingFamilyId(family.id);
    try {
      const res = await fetch(
        `/api/catalog/raw-product-families/${encodeURIComponent(family.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          message?: string;
        };
        setError(body.message ?? 'Failed to update product status.');
        return;
      }
      await fetchSavedPage();
    } catch {
      setError('Network error while updating product status.');
    } finally {
      setUpdatingFamilyId(null);
    }
  }

  const catalogPageFamilies = searchResult?.families ?? [];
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

  const savedRangeStart = savedFamilies.length > 0 ? savedOffset + 1 : 0;
  const savedRangeEnd = savedOffset + savedFamilies.length;
  const savedCurrentPage = Math.floor(savedOffset / SAVED_PAGE_LIMIT) + 1;
  const savedTotalPages = Math.max(1, Math.ceil(savedTotal / SAVED_PAGE_LIMIT));

  return (
    <div className="space-y-6">
      {/* Top View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
        <div
          className="flex gap-2"
          role="tablist"
          aria-label="Raw products views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'catalog'}
            onClick={() => setActiveTab('catalog')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'catalog'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Supplier Catalog
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saved'}
            onClick={() => {
              setActiveTab('saved');
              void fetchSavedPage();
            }}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'saved'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Saved Products ({savedTotal})
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Browse live supplier families, verify pricing &amp; colors, and save
          only vetted House Blanks for artwork curation.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-800 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      ) : null}

      {toast ? (
        <div
          data-testid="selection-toast"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-700/70 bg-emerald-950/40 px-4 py-2.5 text-sm text-emerald-200"
        >
          <span>{toast.message}</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveTab('saved');
                void fetchSavedPage({ offset: 0 });
              }}
              className="font-medium text-emerald-300 underline hover:text-emerald-200"
            >
              View in Saved Products
            </button>
            {toast.familyId ? (
              <Link
                href={`/raw-products/${toast.familyId}`}
                className="rounded border border-emerald-600 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50"
              >
                Curate →
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs text-slate-400 hover:text-white"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        </div>
      ) : null}

      {activeTab === 'catalog' ? (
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
            <span className="text-slate-400">
              {catalogTotalPages !== null
                ? `Page ${catalogCurrentPage} of ${catalogTotalPages}`
                : `Page ${catalogCurrentPage}`}
            </span>
          </div>

          {/* Live Grouped Product Families Grid */}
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
          ) : (
            <div
              data-testid="catalog-product-grid"
              className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
            >
              {catalogPageFamilies.map((fam) => {
                const cacheKey = `${fam.familyKey}::${selectedMarket.id}`;
                const hydrated = hydratedByKey[cacheKey];
                const isHydrating = Boolean(hydratingKeys[cacheKey]);
                const savedMatch = savedByFamilyKey[fam.familyKey];
                const isSelecting = selectingFamilyKey === fam.familyKey;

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

                return (
                  <article
                    key={fam.familyKey}
                    data-testid="catalog-family-card"
                    className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70 shadow-sm transition hover:border-slate-700"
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

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400/90">
                            {fam.brand ?? 'House Blank Candidate'}
                          </span>
                          {savedMatch ? (
                            <span className="rounded-full border border-emerald-700/80 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              SAVED
                            </span>
                          ) : null}
                        </div>

                        <h3 className="line-clamp-2 text-base font-semibold leading-snug text-white">
                          {fam.familyTitle}
                        </h3>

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

                        {savedMatch ? (
                          <Link
                            href={`/raw-products/${savedMatch.id}`}
                            className="shrink-0 rounded-md border border-emerald-700 bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/60"
                          >
                            Saved · Curate →
                          </Link>
                        ) : canOperate ? (
                          <button
                            type="button"
                            disabled={isSelecting}
                            onClick={() => void handleSelectProductFamily(fam)}
                            className="shrink-0 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                          >
                            {isSelecting ? 'Saving...' : 'Select Product'}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Read-only
                          </span>
                        )}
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
      ) : (
        <section data-testid="saved-products-panel" className="space-y-5">
          {/* Saved Products Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search saved products"
                value={savedSearchInput}
                onChange={(e) => setSavedSearchInput(e.target.value)}
                placeholder="Search saved products or SKU..."
                className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white placeholder-slate-500"
              />
              <select
                aria-label="Filter saved products by catalog"
                value={savedCatalogFilter}
                onChange={(e) => {
                  setSavedCatalogFilter(e.target.value);
                  setSavedOffset(0);
                }}
                className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-slate-200"
              >
                <option value="ALL">All Catalogs</option>
                {savedCatalogOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_TABS.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => {
                    setSavedStatusFilter(status);
                    setSavedOffset(0);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    savedStatusFilter === status
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {savedLoading
                ? 'Loading saved products...'
                : `Showing ${savedRangeStart}–${savedRangeEnd} of ${savedTotal} saved products`}
            </span>
            <span>
              Page {savedCurrentPage} of {savedTotalPages}
            </span>
          </div>

          {savedFamilies.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
              <p className="text-sm text-slate-300">
                No saved products matched the current filters.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className="mt-3 rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Browse Supplier Catalog
              </button>
            </div>
          ) : (
            <div
              data-testid="saved-product-grid"
              className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
            >
              {savedFamilies.map((family) => {
                const isUpdating = updatingFamilyId === family.id;
                const colorOptions: CatalogColorOptionDto[] = [];
                const seenColors = new Set<string>();
                for (const v of family.variants) {
                  const name =
                    v.options.GarmentColor ??
                    v.options.FrameColor ??
                    v.options.Color ??
                    null;
                  if (!name) continue;
                  const norm = name.trim().toLowerCase();
                  if (!seenColors.has(norm)) {
                    seenColors.add(norm);
                    colorOptions.push({ name, hex: v.colorHex });
                  }
                }
                const activeColor =
                  activeSwatchByFamily[family.id] ?? colorOptions[0] ?? null;
                const selectedVariantCount = family.variants.filter(
                  (v) => v.isSelectedForOffers,
                ).length;
                const priceInfo = formatSavedPrice(family.basePriceSummaries);
                const brandName =
                  family.familyAttributes.ApparelManufacturer &&
                  family.familyAttributes.ApparelManufacturer !== 'none'
                    ? family.familyAttributes.ApparelManufacturer.replace(
                        /-/g,
                        ' ',
                      )
                    : null;

                return (
                  <article
                    key={family.id}
                    data-testid="saved-family-card"
                    className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70"
                  >
                    <ProductFamilyVisual
                      category={inferSavedCategory(family.catalogUid)}
                      provider={family.provider}
                      catalogUid={family.catalogUid}
                      title={family.name}
                      activeColorHex={activeColor?.hex ?? null}
                      activeColorName={activeColor?.name ?? null}
                    />

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            {brandName
                              ? `${brandName} · V${family.version}`
                              : `House Blank · V${family.version}`}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[family.status]}`}
                          >
                            {family.status}
                          </span>
                        </div>

                        <Link href={`/raw-products/${family.id}`}>
                          <h3 className="line-clamp-2 text-base font-semibold text-white hover:text-emerald-300">
                            {family.name}
                          </h3>
                        </Link>

                        {colorOptions.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {colorOptions.slice(0, 8).map((color) => {
                              const swatchHex = resolveSwatchHex(
                                color.name,
                                color.hex,
                              );
                              return (
                                <button
                                  key={color.name}
                                  type="button"
                                  title={color.name}
                                  onClick={() =>
                                    setActiveSwatchByFamily((prev) => ({
                                      ...prev,
                                      [family.id]: color,
                                    }))
                                  }
                                  className="h-3.5 w-3.5 rounded-full border border-slate-600 hover:border-white"
                                  style={{ backgroundColor: swatchHex }}
                                />
                              );
                            })}
                            {colorOptions.length > 8 ? (
                              <span className="text-[10px] text-slate-400">
                                +{colorOptions.length - 8}
                              </span>
                            ) : null}
                          </div>
                        ) : null}

                        <p className="text-xs text-slate-300">
                          Selected: {selectedVariantCount}/
                          {family.variants.length}{' '}
                          {family.variants.length === 1
                            ? 'variant'
                            : 'variants'}
                        </p>
                      </div>

                      <div className="mt-4 flex items-end justify-between gap-2 border-t border-slate-800/80 pt-3">
                        <div>
                          <p className="text-sm font-bold text-white">
                            {priceInfo.headline}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {priceInfo.detail}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {canOperate && family.status !== 'SHORTLISTED' ? (
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() =>
                                void handleStatusChange(family, 'SHORTLISTED')
                              }
                              className="rounded border border-emerald-700 bg-emerald-950/60 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-900/60 disabled:opacity-50"
                            >
                              Shortlist
                            </button>
                          ) : null}
                          {isAdmin && family.status !== 'ARCHIVED' ? (
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() =>
                                void handleStatusChange(family, 'ARCHIVED')
                              }
                              className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                            >
                              Archive
                            </button>
                          ) : null}
                          <Link
                            href={`/raw-products/${family.id}`}
                            className="rounded border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700"
                          >
                            Curate →
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Saved Products Pagination */}
          <div
            data-testid="saved-pagination"
            className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3 text-xs text-slate-300"
          >
            <span>
              Page {savedCurrentPage} of {savedTotalPages} ({savedTotal} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={savedOffset === 0 || savedLoading}
                onClick={() =>
                  setSavedOffset((prev) =>
                    Math.max(0, prev - SAVED_PAGE_LIMIT),
                  )
                }
                className="rounded border border-slate-700 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={!savedHasMore || savedLoading}
                onClick={() => setSavedOffset((prev) => prev + SAVED_PAGE_LIMIT)}
                className="rounded border border-slate-700 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

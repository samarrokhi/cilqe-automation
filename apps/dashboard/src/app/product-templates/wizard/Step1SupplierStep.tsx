'use client';

import type {
  BlankCategory,
  CatalogFamilyVariantsResponseDto,
  CatalogSearchFamilyPreviewDto,
  CatalogSearchResponseDto,
  CatalogVariantPriceQuoteDto,
  CatalogVariantPricesResponseDto,
  ProviderCatalogSummaryDto,
  ProviderId,
  TemplateVariantSnapshotDto,
} from '@cilqe/generated-types';
import { useEffect, useMemo, useState } from 'react';
import { ProductFamilyVisual } from '@/components/ProductFamilyVisual';
import {
  deriveAssetChecklistSlots,
  extractDistinctColors,
  extractDistinctSizes,
  extractVariantColor,
  extractVariantSize,
  toTemplateVariantSnapshot,
} from './wizard-helpers';

export interface SelectedSupplierFamilyPayload {
  readonly provider: ProviderId;
  readonly catalogUid: string;
  readonly externalFamilyKey: string;
  readonly familyName: string;
  readonly category: BlankCategory;
  readonly brand: string | null;
  readonly printPlacementLabel: string | null;
  readonly fabricSummary: string | null;
  readonly familyAttributes: Record<string, string>;
  readonly variantAxes: string[];
  readonly variants: TemplateVariantSnapshotDto[];
  readonly loadedDetail?: CatalogFamilyVariantsResponseDto;
}

export interface Step1SupplierStepProps {
  readonly provider: ProviderId;
  readonly catalogUid: string;
  readonly externalFamilyKey: string;
  readonly familyName: string;
  readonly category: BlankCategory;
  readonly fabricSummary: string | null;
  readonly variants: readonly TemplateVariantSnapshotDto[];
  readonly onSelectFamily: (payload: SelectedSupplierFamilyPayload) => void;
  readonly onChangeVariants: (variants: TemplateVariantSnapshotDto[]) => void;
}

const MARKET_PRESETS = [
  { id: 'DE-EUR', label: 'DE · EUR', country: 'DE', currency: 'EUR' },
  { id: 'US-USD', label: 'US · USD', country: 'US', currency: 'USD' },
  { id: 'GB-GBP', label: 'GB · GBP', country: 'GB', currency: 'GBP' },
] as const;

const CORE_SIZES = new Set(['S', 'M', 'L', 'XL', '2XL']);

function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

export function Step1SupplierStep({
  provider,
  catalogUid,
  externalFamilyKey,
  familyName,
  category,
  fabricSummary,
  variants,
  onSelectFamily,
  onChangeVariants,
}: Step1SupplierStepProps) {
  const [catalogs, setCatalogs] = useState<ProviderCatalogSummaryDto[]>([]);
  const [activeCatalogUid, setActiveCatalogUid] = useState(catalogUid || 't-shirts');
  const [searchText, setSearchText] = useState('');
  const [families, setFamilies] = useState<CatalogSearchFamilyPreviewDto[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchRevision, setSearchRevision] = useState(0);
  const [loadingCatalogs, setLoadingCatalogs] = useState(false);
  const [loadingFamilyUid, setLoadingFamilyUid] = useState<string | null>(null);
  const [allLoadedVariants, setAllLoadedVariants] = useState<TemplateVariantSnapshotDto[]>(
    () => [...variants],
  );
  const [marketId, setMarketId] = useState<string>('DE-EUR');
  const [previewQuotes, setPreviewQuotes] = useState<CatalogVariantPriceQuoteDto[]>([]);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMarket = useMemo(
    () => MARKET_PRESETS.find((m) => m.id === marketId) ?? MARKET_PRESETS[0],
    [marketId],
  );

  // Sync full variant pool when resuming an existing template draft
  useEffect(() => {
    setAllLoadedVariants((prev) => {
      if (prev.length >= variants.length && prev.length > 0) return prev;
      return [...variants];
    });
  }, [variants]);

  useEffect(() => {
    let active = true;
    async function loadCatalogList() {
      const res = await fetch(`/api/catalog/providers/${provider}/catalogs`, {
        cache: 'no-store',
      }).catch(() => null);
      if (!active || !res?.ok) return;
      const body = (await res.json()) as { items?: ProviderCatalogSummaryDto[] };
      const list = body.items ?? [];
      setCatalogs(list);
      if (list.length > 0 && !list.some((c) => c.catalogUid === activeCatalogUid)) {
        setActiveCatalogUid(list[0]!.catalogUid);
      }
    }
    void loadCatalogList();
    return () => {
      active = false;
    };
  }, [provider, activeCatalogUid]);

  useEffect(() => {
    if (!activeCatalogUid) return;
    const controller = new AbortController();
    async function searchFamilies() {
      setLoadingCatalogs(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(activeCatalogUid)}/search`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              ...(searchRevision > 0 ? { 'x-cilqe-refresh': '1' } : {}),
            },
            signal: controller.signal,
            body: JSON.stringify({
              attributeFilters: { ProductStatus: ['activated'] },
              limit: 24,
              offset: 0,
            }),
          },
        );
        if (controller.signal.aborted) return;
        const raw = (await res.json().catch(() => ({}))) as
          | CatalogSearchResponseDto
          | { message?: string };
        if (!res.ok) {
          setFamilies([]);
          setHasMore(false);
          setError(('message' in raw && raw.message) || 'Unable to load supplier catalog products.');
          return;
        }
        const body = raw as CatalogSearchResponseDto;
        setFamilies(body.families);
        setHasMore(Boolean(body.hasMore));
      } catch {
        if (!controller.signal.aborted) {
          setFamilies([]);
          setHasMore(false);
          setError('Unable to load supplier catalog products.');
        }
      } finally {
        if (!controller.signal.aborted) setLoadingCatalogs(false);
      }
    }
    void searchFamilies();
    return () => {
      controller.abort();
    };
  }, [provider, activeCatalogUid, searchRevision]);

  async function handleLoadMoreFamilies() {
    if (!activeCatalogUid || loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(activeCatalogUid)}/search`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(searchRevision > 0 ? { 'x-cilqe-refresh': '1' } : {}),
          },
          body: JSON.stringify({
            attributeFilters: { ProductStatus: ['activated'] },
            limit: 24,
            offset: families.length,
          }),
        },
      );
      const raw = (await res.json().catch(() => ({}))) as
        | CatalogSearchResponseDto
        | { message?: string };
      if (!res.ok) {
        setError(('message' in raw && raw.message) || 'Unable to load more supplier products.');
        return;
      }
      const body = raw as CatalogSearchResponseDto;
      setFamilies((prev) => {
        const seen = new Set(prev.map((f) => f.familyKey));
        return [...prev, ...body.families.filter((f) => !seen.has(f.familyKey))];
      });
      setHasMore(Boolean(body.hasMore));
    } finally {
      setLoadingMore(false);
    }
  }

  const visibleFamilies = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return families;
    return families.filter((f) =>
      `${f.familyTitle} ${f.brand ?? ''} ${f.fabricSummary ?? ''}`.toLowerCase().includes(q),
    );
  }, [families, searchText]);

  async function handleChooseFamily(fam: CatalogSearchFamilyPreviewDto) {
    setLoadingFamilyUid(fam.familyKey);
    setError(null);
    setPreviewQuotes([]);
    try {
      const res = await fetch(
        `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(fam.catalogUid)}/family-variants`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            familyKey: fam.familyKey,
            familyAttributes: fam.familyAttributes,
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as
        | CatalogFamilyVariantsResponseDto
        | { message?: string };
      if (!res.ok) {
        setError(('message' in body && body.message) || 'Failed to load supplier family variants.');
        return;
      }

      const detail = body as CatalogFamilyVariantsResponseDto;
      const activeOnly = detail.variants.filter((v) => v.status === 'ACTIVE');
      const sourceList = activeOnly.length > 0 ? activeOnly : detail.variants;
      const snapshots = sourceList.map(toTemplateVariantSnapshot);
      setAllLoadedVariants(snapshots);

      onSelectFamily({
        provider: detail.provider,
        catalogUid: detail.catalogUid,
        externalFamilyKey: detail.familyKey,
        familyName: detail.familyTitle,
        category: detail.inferredCategory,
        brand: detail.brand,
        printPlacementLabel: detail.printPlacementLabel,
        fabricSummary: detail.fabricSummary,
        familyAttributes: detail.familyAttributes,
        variantAxes: detail.variantAxes,
        variants: snapshots,
        loadedDetail: detail,
      });
    } finally {
      setLoadingFamilyUid(null);
    }
  }

  async function handlePreviewBaseCosts() {
    if (variants.length === 0) return;
    setLoadingPrices(true);
    setError(null);
    try {
      const uids = [...new Set(variants.map((v) => v.externalProductUid))].slice(0, 15);
      const res = await fetch(`/api/catalog/providers/${provider}/prices`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          productUids: uids,
          country: selectedMarket.country,
          currency: selectedMarket.currency,
        }),
      });
      if (!res.ok) {
        setError('Unable to fetch live supplier base costs.');
        return;
      }
      const data = (await res.json()) as CatalogVariantPricesResponseDto;
      setPreviewQuotes(data.quotes);
    } finally {
      setLoadingPrices(false);
    }
  }

  const selectedUids = useMemo(
    () => new Set(variants.map((v) => v.externalProductUid)),
    [variants],
  );

  const poolForSelection = allLoadedVariants.length >= variants.length ? allLoadedVariants : variants;
  const colorPalette = useMemo(
    () => extractDistinctColors(poolForSelection, category, fabricSummary),
    [poolForSelection, category, fabricSummary],
  );
  const sizePalette = useMemo(
    () => extractDistinctSizes(poolForSelection),
    [poolForSelection],
  );
  const selectedColors = useMemo(
    () => extractDistinctColors(variants, category, fabricSummary),
    [variants, category, fabricSummary],
  );
  const selectedSizes = useMemo(() => extractDistinctSizes(variants), [variants]);

  const checklistSlots = useMemo(
    () => deriveAssetChecklistSlots(category, variants, 'front', fabricSummary),
    [category, variants, fabricSummary],
  );

  const priceSummary = useMemo(() => {
    if (previewQuotes.length === 0) return null;
    const costs = previewQuotes.map((q) => q.unitCostCents);
    return {
      min: Math.min(...costs),
      max: Math.max(...costs),
      currency: selectedMarket.currency,
      count: costs.length,
    };
  }, [previewQuotes, selectedMarket.currency]);

  function toggleColor(colorName: string) {
    const activeColors = new Set(selectedColors.map((c) => c.name.toLowerCase()));
    if (activeColors.has(colorName.toLowerCase())) {
      activeColors.delete(colorName.toLowerCase());
    } else {
      activeColors.add(colorName.toLowerCase());
    }
    const activeSizeSet = new Set(selectedSizes.map((s) => s.toLowerCase()));
    const next = poolForSelection.filter(
      (v) =>
        activeColors.has(extractVariantColor(v).toLowerCase()) &&
        (activeSizeSet.size === 0 || activeSizeSet.has(extractVariantSize(v).toLowerCase())),
    );
    if (next.length > 0) onChangeVariants(next);
  }

  function toggleSize(sizeName: string) {
    const activeSizeSet = new Set(selectedSizes.map((s) => s.toLowerCase()));
    if (activeSizeSet.has(sizeName.toLowerCase())) {
      activeSizeSet.delete(sizeName.toLowerCase());
    } else {
      activeSizeSet.add(sizeName.toLowerCase());
    }
    const activeColors = new Set(selectedColors.map((c) => c.name.toLowerCase()));
    const next = poolForSelection.filter(
      (v) =>
        activeSizeSet.has(extractVariantSize(v).toLowerCase()) &&
        (activeColors.size === 0 || activeColors.has(extractVariantColor(v).toLowerCase())),
    );
    if (next.length > 0) onChangeVariants(next);
  }

  function applyCoreSizesPreset() {
    const activeColors = new Set(selectedColors.map((c) => c.name.toLowerCase()));
    const next = poolForSelection.filter(
      (v) =>
        CORE_SIZES.has(extractVariantSize(v).toUpperCase()) &&
        (activeColors.size === 0 || activeColors.has(extractVariantColor(v).toLowerCase())),
    );
    if (next.length > 0) onChangeVariants(next);
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-700 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setSearchRevision((r) => r + 1);
            }}
            className="rounded border border-rose-600/70 bg-rose-900/50 px-2.5 py-1 text-[11px] font-medium text-rose-100 hover:bg-rose-800/60"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Embedded Supplier Catalog Search */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">1. Choose a Supplier Product</h2>
            <p className="text-xs text-slate-400">
              Select 1 supplier blank family from Gelato Catalog v3. Templates are market-agnostic
              and reusable across DE, US, and GB.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Supplier Catalog"
              value={activeCatalogUid}
              onChange={(e) => setActiveCatalogUid(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            >
              {catalogs.length === 0 ? (
                <option value={activeCatalogUid}>{activeCatalogUid}</option>
              ) : (
                catalogs.map((c) => (
                  <option key={c.catalogUid} value={c.catalogUid}>
                    {c.title}
                  </option>
                ))
              )}
            </select>
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter supplier families..."
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        {loadingCatalogs ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 animate-pulse rounded-lg border border-slate-800 bg-slate-950/60" />
            ))}
          </div>
        ) : (
          <div
            data-testid="wizard-supplier-grid"
            className="mt-4 grid max-h-80 gap-3 overflow-y-auto pr-1 sm:grid-cols-2"
          >
            {visibleFamilies.map((fam) => {
              const isSelected = fam.familyKey === externalFamilyKey;
              const isBusy = loadingFamilyUid === fam.familyKey;
              return (
                <button
                  key={fam.familyKey}
                  type="button"
                  data-testid="wizard-supplier-card"
                  disabled={Boolean(loadingFamilyUid)}
                  onClick={() => void handleChooseFamily(fam)}
                  className={`flex items-center gap-3 rounded-lg border p-3 text-left transition ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-950/30 ring-1 ring-emerald-500/40'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                  }`}
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded border border-slate-800 bg-slate-900">
                    <ProductFamilyVisual
                      category={fam.inferredCategory}
                      provider={provider}
                      catalogUid={fam.catalogUid}
                      title={fam.familyTitle}
                      previewImageUrl={fam.previewImageUrl}
                      activeColorHex={fam.colorSwatches[0] ?? null}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                        {fam.brand ?? fam.inferredCategory}
                      </span>
                      {isSelected ? (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Selected
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-xs font-semibold text-white">
                      {isBusy ? 'Loading variants...' : fam.familyTitle}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {fam.variantCount} variant(s)
                      {fam.printPlacementLabel ? ` · ${fam.printPlacementLabel}` : ''}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {hasMore && !loadingCatalogs ? (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void handleLoadMoreFamilies()}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/60 disabled:opacity-50"
            >
              {loadingMore ? 'Loading more families...' : 'Load More Families'}
            </button>
          </div>
        ) : null}
      </section>

      {/* Variant & Colorway Curation */}
      {externalFamilyKey ? (
        <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Curate Colors &amp; Sizes — {familyName}
              </h3>
              <p className="text-xs text-slate-400">
                {variants.length} of {poolForSelection.length} variant SKU(s) active on this Cilqe
                template.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Live Cost Preview Market"
                value={marketId}
                onChange={(e) => {
                  setMarketId(e.target.value);
                  setPreviewQuotes([]);
                }}
                className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
              >
                {MARKET_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={loadingPrices || variants.length === 0}
                onClick={() => void handlePreviewBaseCosts()}
                className="rounded border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:border-emerald-500/60 disabled:opacity-50"
              >
                {loadingPrices ? 'Quoting...' : 'Preview Live Base Costs'}
              </button>
            </div>
          </div>

          {priceSummary ? (
            <div className="rounded-lg border border-sky-800/50 bg-sky-950/20 px-3 py-2 text-xs text-sky-200">
              Ephemeral live supplier cost ({selectedMarket.country}/{priceSummary.currency},{' '}
              {priceSummary.count} sampled SKUs):{' '}
              <strong>
                {formatMoney(priceSummary.min, priceSummary.currency)}
                {priceSummary.min !== priceSummary.max
                  ? ` – ${formatMoney(priceSummary.max, priceSummary.currency)}`
                  : ''}
              </strong>{' '}
              (not stored on template).
            </div>
          ) : null}

          {/* Colorway Chips */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Colorways ({selectedColors.length}/{colorPalette.length})
            </span>
            <div className="flex flex-wrap gap-2">
              {colorPalette.map((c) => {
                const active = selectedColors.some(
                  (sc) => sc.name.toLowerCase() === c.name.toLowerCase(),
                );
                return (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => toggleColor(c.name)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-950/40 text-white'
                        : 'border-slate-800 bg-slate-950 text-slate-500 hover:border-slate-600'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-slate-500"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                    <span className="text-[10px] text-slate-400">({c.textilePattern})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Pills */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">
                Sizes ({selectedSizes.length}/{sizePalette.length})
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChangeVariants([...poolForSelection])}
                  className="text-emerald-400 underline hover:text-emerald-300"
                >
                  Select All ({selectedUids.size})
                </button>
                <button
                  type="button"
                  onClick={applyCoreSizesPreset}
                  className="text-slate-300 underline hover:text-white"
                >
                  Core S–2XL
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {sizePalette.map((sz) => {
                const active = selectedSizes.includes(sz);
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => toggleSize(sz)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-950/40 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-500 hover:border-slate-600'
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-detected Textile Buckets Summary */}
          <div
            data-testid="step1-textile-buckets"
            className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300"
          >
            <span className="font-semibold text-emerald-300">
              Auto-Detected Step 4 Blank Photo Slots:
            </span>{' '}
            {checklistSlots.map((slot) => slot.label).join(' · ')}
          </div>
        </section>
      ) : null}
    </div>
  );
}

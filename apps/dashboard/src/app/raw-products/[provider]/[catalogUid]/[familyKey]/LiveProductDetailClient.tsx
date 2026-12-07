'use client';

import type {
  BlankFamilyReadinessItemDto,
  BlankFamilyReadinessResponseDto,
  CatalogFamilyVariantsResponseDto,
  CatalogVariantDetailDto,
  CatalogVariantPriceQuoteDto,
  CatalogVariantPricesResponseDto,
  OfferVariantSnapshotDto,
  PaginatedProductBundlesResponseDto,
  ProductBundleDto,
  ProductOfferDto,
  ProviderId,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ProductFamilyVisual,
  resolveSwatchHex,
} from '@/components/ProductFamilyVisual';

export interface LiveProductDetailClientProps {
  readonly provider: ProviderId;
  readonly catalogUid: string;
  readonly familyKey: string;
  readonly initialFamily: CatalogFamilyVariantsResponseDto | null;
  readonly initialCountry: string;
  readonly initialCurrency: string;
  readonly userRoles: readonly Role[];
}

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

const CORE_SIZES = new Set(['S', 'M', 'L', 'XL', 'S M', 'M L', 'L XL']);

const MARKET_PRESETS = [
  { id: 'DE-EUR', label: 'DE · EUR', country: 'DE', currency: 'EUR' },
  { id: 'US-USD', label: 'US · USD', country: 'US', currency: 'USD' },
  { id: 'GB-GBP', label: 'GB · GBP', country: 'GB', currency: 'GBP' },
] as const;

const PRICE_BATCH_SIZE = 15;

function formatMoney(cents: number, currency: string): string {
  const amount = cents / 100;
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

function isAvailableInCountry(
  variant: CatalogVariantDetailDto,
  countryCode: string,
): boolean {
  const code = countryCode.trim().toUpperCase();
  if (!code || !/^[A-Z]{2}$/.test(code)) return true;
  if (variant.notSupportedCountries.includes(code)) return false;
  if (
    variant.supportedCountries.length > 0 &&
    !variant.supportedCountries.includes(code)
  ) {
    return false;
  }
  return true;
}

function pickRowAndColAxes(
  axes: readonly string[],
): { rowAxis: string | null; colAxis: string | null } {
  if (axes.length < 2) {
    return { rowAxis: axes[0] ?? null, colAxis: null };
  }
  const colorLike =
    axes.find((a) => /color|material|frame/i.test(a)) ?? axes[0] ?? null;
  const sizeLike =
    axes.find(
      (a) => a !== colorLike && /size|format|orientation|model/i.test(a),
    ) ??
    axes.find((a) => a !== colorLike) ??
    null;
  return { rowAxis: colorLike, colAxis: sizeLike };
}

function sortAxisValues(values: readonly string[]): string[] {
  return [...values].sort((a, b) => {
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

function buildDefaultSelectionMap(
  variants: readonly CatalogVariantDetailDto[],
  countryCode: string,
): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const v of variants) {
    map[v.externalProductUid] =
      v.status === 'ACTIVE' && isAvailableInCountry(v, countryCode);
  }
  return map;
}

function extractColorFromVariant(v: CatalogVariantDetailDto): string | null {
  return (
    v.options.GarmentColor ??
    v.options.FrameColor ??
    v.options.Color ??
    null
  );
}

function extractSizeFromVariant(v: CatalogVariantDetailDto): string | null {
  return (
    v.options.GarmentSize ??
    v.options.MugSize ??
    v.options.UnifiedPaperFormat ??
    v.options.PaperFormat ??
    v.options.PhoneModel ??
    v.options.Size ??
    null
  );
}

function toOfferVariantSnapshot(
  variant: CatalogVariantDetailDto,
  quote: CatalogVariantPriceQuoteDto,
): OfferVariantSnapshotDto {
  return {
    externalProductUid: variant.externalProductUid,
    title: variant.title,
    options: { ...variant.options },
    colorHex: variant.colorHex,
    weightGrams: variant.weightGrams,
    dimensions: variant.dimensions.map((d) => ({ ...d })),
    supportedCountries: [...variant.supportedCountries],
    notSupportedCountries: [...variant.notSupportedCountries],
    unitCostCents: quote.unitCostCents,
    currency: quote.currency,
    priceFetchedAt: quote.priceFetchedAt,
  };
}

export function LiveProductDetailClient({
  provider,
  catalogUid,
  familyKey,
  initialFamily,
  initialCountry,
  initialCurrency,
  userRoles,
}: LiveProductDetailClientProps) {
  const canOperate =
    userRoles.includes('operator') || userRoles.includes('admin');

  const [family, setFamily] = useState<CatalogFamilyVariantsResponseDto | null>(
    initialFamily,
  );
  const [loadingFamily, setLoadingFamily] = useState(!initialFamily);
  const [familyLoadError, setFamilyLoadError] = useState<string | null>(null);

  const [country, setCountry] = useState(initialCountry);
  const [currency, setCurrency] = useState(initialCurrency);
  const [hideUnavailable, setHideUnavailable] = useState(false);

  const normalizedCountry = country.trim().toUpperCase() || 'DE';
  const normalizedCurrency = currency.trim().toUpperCase() || 'EUR';
  const marketKey = `${normalizedCountry}::${normalizedCurrency}`;

  const [selectionMap, setSelectionMap] = useState<Record<string, boolean>>(() =>
    initialFamily
      ? buildDefaultSelectionMap(initialFamily.variants, initialCountry)
      : {},
  );
  const [pricesByMarket, setPricesByMarket] = useState<
    Record<string, Record<string, CatalogVariantPriceQuoteDto>>
  >({});
  const [missingByMarket, setMissingByMarket] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [activeSwatch, setActiveSwatch] = useState<{
    name: string;
    hex: string | null;
  } | null>(null);
  const [blankReadiness, setBlankReadiness] = useState<BlankFamilyReadinessItemDto | null>(null);

  const [priceProgress, setPriceProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Offer & Bundle commit UI states
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerTitle, setOfferTitle] = useState(initialFamily?.familyTitle ?? '');
  const [savingOffer, setSavingOffer] = useState(false);
  const [createdOffer, setCreatedOffer] = useState<ProductOfferDto | null>(null);

  const [bundlePopoverOpen, setBundlePopoverOpen] = useState(false);
  const [loadingBundles, setLoadingBundles] = useState(false);
  const [matchingBundles, setMatchingBundles] = useState<ProductBundleDto[]>([]);
  const [bundleTargetMode, setBundleTargetMode] = useState<'existing' | 'new'>(
    'existing',
  );
  const [selectedBundleId, setSelectedBundleId] = useState<string>('');
  const [newBundleTitle, setNewBundleTitle] = useState('');
  const [bundleItemLabel, setBundleItemLabel] = useState(
    initialFamily?.familyTitle ?? '',
  );
  const [bundleItemQty, setBundleItemQty] = useState<number>(1);
  const [savingBundle, setSavingBundle] = useState(false);
  const [bundleToast, setBundleToast] = useState<{
    bundleId: string;
    bundleTitle: string;
    itemLabel: string;
  } | null>(null);

  const priceAbortRef = useRef<AbortController | null>(null);
  const hydratedSessionRef = useRef(false);

  const selectionStorageKey = `cilqe:detail-sel:${provider}:${catalogUid}:${familyKey}:${marketKey}`;
  const pricesStorageKey = `cilqe:detail-prices:${provider}:${catalogUid}:${familyKey}`;

  // Fallback client load if SSR couldn't resolve familyKey cold without familyAttributes
  useEffect(() => {
    if (family) return;
    let cancelled = false;

    async function loadFromClient() {
      setLoadingFamily(true);
      setFamilyLoadError(null);
      let familyAttributes: Record<string, string> = {};
      try {
        const storedAttrs = sessionStorage.getItem(
          `cilqe:family-attrs:${provider}:${catalogUid}:${familyKey}`,
        );
        if (storedAttrs) {
          familyAttributes = JSON.parse(storedAttrs) as Record<string, string>;
        }
      } catch {
        // ignore
      }

      try {
        const res = await fetch(
          `/api/catalog/providers/${encodeURIComponent(provider)}/catalogs/${encodeURIComponent(catalogUid)}/family-variants`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ familyKey, familyAttributes }),
          },
        );
        const body = (await res.json().catch(() => ({}))) as
          | CatalogFamilyVariantsResponseDto
          | { message?: string };
        if (!res.ok) {
          if (!cancelled) {
            setFamilyLoadError(
              ('message' in body && body.message) ||
                'Product family could not be loaded.',
            );
          }
          return;
        }
        if (!cancelled) {
          const loaded = body as CatalogFamilyVariantsResponseDto;
          setFamily(loaded);
          setOfferTitle(loaded.familyTitle);
          setBundleItemLabel(loaded.familyTitle);
        }
      } catch {
        if (!cancelled) {
          setFamilyLoadError('Network error while loading product variants.');
        }
      } finally {
        if (!cancelled) setLoadingFamily(false);
      }
    }

    void loadFromClient();
    return () => {
      cancelled = true;
    };
  }, [family, provider, catalogUid, familyKey]);

  // Restore cached market prices from sessionStorage once on mount
  useEffect(() => {
    if (hydratedSessionRef.current) return;
    hydratedSessionRef.current = true;
    try {
      const savedPrices = sessionStorage.getItem(pricesStorageKey);
      if (savedPrices) {
        setPricesByMarket(
          JSON.parse(savedPrices) as Record<
            string,
            Record<string, CatalogVariantPriceQuoteDto>
          >,
        );
      }
    } catch {
      // ignore
    }
  }, [pricesStorageKey]);

  // Persist market prices to sessionStorage when updated
  useEffect(() => {
    if (Object.keys(pricesByMarket).length === 0) return;
    try {
      sessionStorage.setItem(pricesStorageKey, JSON.stringify(pricesByMarket));
    } catch {
      // ignore
    }
  }, [pricesStorageKey, pricesByMarket]);

  // Restore or auto-select available variants whenever family or target market changes
  useEffect(() => {
    if (!family) return;
    try {
      const storedSel = sessionStorage.getItem(selectionStorageKey);
      if (storedSel) {
        setSelectionMap(JSON.parse(storedSel) as Record<string, boolean>);
        return;
      }
    } catch {
      // ignore
    }
    setSelectionMap(buildDefaultSelectionMap(family.variants, normalizedCountry));
  }, [family, normalizedCountry, selectionStorageKey]);

  // Persist current selection map per market
  useEffect(() => {
    if (!family || Object.keys(selectionMap).length === 0) return;
    try {
      sessionStorage.setItem(selectionStorageKey, JSON.stringify(selectionMap));
    } catch {
      // ignore
    }
  }, [family, selectionMap, selectionStorageKey]);

  // Abort in-flight pricing calls when market changes or on unmount
  useEffect(() => {
    return () => {
      priceAbortRef.current?.abort();
    };
  }, [marketKey]);

  function handleMarketChange(nextCountry: string, nextCurrency: string) {
    priceAbortRef.current?.abort();
    setPriceProgress(null);
    setError(null);
    setCountry(nextCountry.toUpperCase());
    setCurrency(nextCurrency.toUpperCase());
  }

  const activeMarketPrices = pricesByMarket[marketKey] ?? {};
  const activeMarketMissing = missingByMarket[marketKey] ?? {};

  const selectedVariants = useMemo(() => {
    if (!family) return [];
    return family.variants.filter((v) => Boolean(selectionMap[v.externalProductUid]));
  }, [family, selectionMap]);

  const unpricedSelectedVariants = useMemo(
    () =>
      selectedVariants.filter(
        (v) => !activeMarketPrices[v.externalProductUid],
      ),
    [selectedVariants, activeMarketPrices],
  );

  const selectedUnavailableVariants = useMemo(
    () =>
      selectedVariants.filter(
        (v) => !isAvailableInCountry(v, normalizedCountry),
      ),
    [selectedVariants, normalizedCountry],
  );

  const allUnavailableVariants = useMemo(() => {
    if (!family) return [];
    return family.variants.filter(
      (v) => !isAvailableInCountry(v, normalizedCountry),
    );
  }, [family, normalizedCountry]);

  const selectedPriceSummary = useMemo(() => {
    const costs = selectedVariants
      .map((v) => activeMarketPrices[v.externalProductUid]?.unitCostCents)
      .filter((c): c is number => typeof c === 'number');
    if (costs.length === 0) return null;
    return {
      min: Math.min(...costs),
      max: Math.max(...costs),
      pricedCount: costs.length,
    };
  }, [selectedVariants, activeMarketPrices]);

  const colorOptions = useMemo(() => {
    if (!family) return [];
    const seen = new Map<string, { name: string; hex: string | null }>();
    for (const v of family.variants) {
      const color = extractColorFromVariant(v);
      if (!color) continue;
      const key = color.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, { name: color, hex: v.colorHex });
      }
    }
    return [...seen.values()];
  }, [family]);

  useEffect(() => {
    if (!family) {
      setBlankReadiness(null);
      return;
    }
    const controller = new AbortController();
    const fabricType =
      family.familyAttributes['Primary fabric type'] ??
      family.familyAttributes['Primaryfabrictype'] ??
      family.fabricSummary ??
      undefined;

    async function loadReadiness() {
      if (!family) return;
      try {
        const res = await fetch('/api/creative/studio-bases/readiness', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            families: [
              {
                blankFamilyKey: family.familyKey,
                category: family.inferredCategory,
                views: ['front'],
                colors: colorOptions.map((c) => ({
                  colorHex: resolveSwatchHex(c.name, c.hex),
                  colorName: c.name,
                  ...(fabricType ? { fabricType } : {}),
                })),
              },
            ],
          }),
        });
        if (!res.ok || controller.signal.aborted) return;
        const data = (await res.json()) as BlankFamilyReadinessResponseDto;
        setBlankReadiness(data.items[0] ?? null);
      } catch {
        // Best-effort readiness lookup
      }
    }

    void loadReadiness();
    return () => {
      controller.abort();
    };
  }, [family, colorOptions]);

  const weightSummary = useMemo(() => {
    if (!family) return null;
    const weights = family.variants
      .map((v) => v.weightGrams)
      .filter((w): w is number => typeof w === 'number' && w > 0);
    if (weights.length === 0) return null;
    const min = Math.min(...weights);
    const max = Math.max(...weights);
    return min === max ? `${min} g` : `${min}–${max} g`;
  }, [family]);

  const matrixModel = useMemo(() => {
    if (!family) return null;
    const { rowAxis, colAxis } = pickRowAndColAxes(family.variantAxes);
    if (!rowAxis || !colAxis) return null;

    const visibleVariants = hideUnavailable
      ? family.variants.filter((v) => isAvailableInCountry(v, normalizedCountry))
      : family.variants;

    const rowValues = sortAxisValues([
      ...new Set(
        visibleVariants
          .map((v) => v.options[rowAxis])
          .filter((val): val is string => Boolean(val)),
      ),
    ]);
    const colValues = sortAxisValues([
      ...new Set(
        visibleVariants
          .map((v) => v.options[colAxis])
          .filter((val): val is string => Boolean(val)),
      ),
    ]);
    if (rowValues.length === 0 || colValues.length === 0) return null;

    const cellMap = new Map<string, CatalogVariantDetailDto>();
    const rowSwatchMap = new Map<string, string>();
    for (const v of visibleVariants) {
      const r = v.options[rowAxis];
      const c = v.options[colAxis];
      if (!r || !c) continue;
      cellMap.set(`${r}::${c}`, v);
      if (v.colorHex && !rowSwatchMap.has(r)) {
        rowSwatchMap.set(r, v.colorHex);
      }
    }
    return { rowAxis, colAxis, rowValues, colValues, cellMap, rowSwatchMap };
  }, [family, hideUnavailable, normalizedCountry]);

  function toggleMatrixRow(rowValue: string) {
    if (!matrixModel) return;
    const rowCells = matrixModel.colValues
      .map((col) => matrixModel.cellMap.get(`${rowValue}::${col}`))
      .filter(
        (v): v is CatalogVariantDetailDto =>
          Boolean(v) && isAvailableInCountry(v!, normalizedCountry),
      );
    if (rowCells.length === 0) return;

    const allSelected = rowCells.every(
      (v) => selectionMap[v.externalProductUid],
    );
    setSelectionMap((prev) => {
      const next = { ...prev };
      for (const v of rowCells) {
        next[v.externalProductUid] = !allSelected;
      }
      return next;
    });
  }

  function toggleMatrixCol(colValue: string) {
    if (!matrixModel) return;
    const colCells = matrixModel.rowValues
      .map((row) => matrixModel.cellMap.get(`${row}::${colValue}`))
      .filter(
        (v): v is CatalogVariantDetailDto =>
          Boolean(v) && isAvailableInCountry(v!, normalizedCountry),
      );
    if (colCells.length === 0) return;

    const allSelected = colCells.every(
      (v) => selectionMap[v.externalProductUid],
    );
    setSelectionMap((prev) => {
      const next = { ...prev };
      for (const v of colCells) {
        next[v.externalProductUid] = !allSelected;
      }
      return next;
    });
  }

  function selectCoreSizes() {
    if (!family) return;
    const next: Record<string, boolean> = {};
    for (const v of family.variants) {
      const size = extractSizeFromVariant(v);
      const normSize = size
        ? size.replace(/[-_]+/g, ' ').trim().toUpperCase()
        : '';
      next[v.externalProductUid] =
        v.status === 'ACTIVE' &&
        isAvailableInCountry(v, normalizedCountry) &&
        CORE_SIZES.has(normSize);
    }
    setSelectionMap(next);
  }

  async function fetchPriceChunksForUids(
    targetUids: readonly string[],
  ): Promise<{
    quotesByUid: Record<string, CatalogVariantPriceQuoteDto>;
    missingUids: string[];
  } | null> {
    if (targetUids.length === 0) {
      return { quotesByUid: { ...activeMarketPrices }, missingUids: [] };
    }
    if (!/^[A-Z]{2}$/.test(normalizedCountry) || !/^[A-Z]{3}$/.test(normalizedCurrency)) {
      setError('Enter a valid 2-letter Country code and 3-letter Currency code.');
      return null;
    }

    priceAbortRef.current?.abort();
    const controller = new AbortController();
    priceAbortRef.current = controller;

    setError(null);
    setPriceProgress({ done: 0, total: targetUids.length });

    const nextQuotes: Record<string, CatalogVariantPriceQuoteDto> = {
      ...activeMarketPrices,
    };
    const nextMissing: Record<string, boolean> = { ...activeMarketMissing };
    const missingList: string[] = [];

    try {
      for (let i = 0; i < targetUids.length; i += PRICE_BATCH_SIZE) {
        if (controller.signal.aborted) return null;
        const batch = targetUids.slice(i, i + PRICE_BATCH_SIZE);
        const res = await fetch(
          `/api/catalog/providers/${encodeURIComponent(provider)}/prices`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              productUids: batch,
              country: normalizedCountry,
              currency: normalizedCurrency,
            }),
          },
        );
        const body = (await res.json().catch(() => ({}))) as
          | CatalogVariantPricesResponseDto
          | { message?: string };
        if (!res.ok) {
          setError(
            ('message' in body && body.message) ||
              `Failed to load prices for ${normalizedCountry}/${normalizedCurrency}.`,
          );
          return null;
        }
        const payload = body as CatalogVariantPricesResponseDto;
        for (const quote of payload.quotes) {
          nextQuotes[quote.externalProductUid] = quote;
          delete nextMissing[quote.externalProductUid];
        }
        for (const missingUid of payload.missingProductUids) {
          nextMissing[missingUid] = true;
          missingList.push(missingUid);
        }
        setPricesByMarket((prev) => ({ ...prev, [marketKey]: { ...nextQuotes } }));
        setMissingByMarket((prev) => ({ ...prev, [marketKey]: { ...nextMissing } }));
        setPriceProgress({
          done: Math.min(targetUids.length, i + batch.length),
          total: targetUids.length,
        });
      }
      return { quotesByUid: nextQuotes, missingUids: missingList };
    } catch (err) {
      if ((err as { name?: string }).name !== 'AbortError') {
        setError('Network error while loading variant prices.');
      }
      return null;
    } finally {
      if (!controller.signal.aborted) {
        setPriceProgress(null);
      }
    }
  }

  async function handleLoadPricesClick(forceRefreshAll = false) {
    if (selectedVariants.length === 0) {
      setError('Select at least one variant before loading prices.');
      return;
    }
    const uids = forceRefreshAll
      ? selectedVariants.map((v) => v.externalProductUid)
      : unpricedSelectedVariants.map((v) => v.externalProductUid);
    await fetchPriceChunksForUids(uids);
  }

  async function ensureSelectedPricesLoaded(): Promise<
    Record<string, CatalogVariantPriceQuoteDto> | null
  > {
    if (selectedVariants.length === 0) {
      setError('Select at least one variant before saving.');
      return null;
    }
    const missingUids = unpricedSelectedVariants.map((v) => v.externalProductUid);
    if (missingUids.length === 0) {
      return activeMarketPrices;
    }
    const fetched = await fetchPriceChunksForUids(missingUids);
    if (!fetched) return null;

    const stillMissing = selectedVariants.filter(
      (v) => !fetched.quotesByUid[v.externalProductUid],
    );
    if (stillMissing.length > 0) {
      setError(
        `${stillMissing.length} selected variant(s) have no price in ${normalizedCountry}/${normalizedCurrency}. Deselect unpriced variants before saving.`,
      );
      return null;
    }
    return fetched.quotesByUid;
  }

  async function handleOpenOfferModal() {
    const quotes = await ensureSelectedPricesLoaded();
    if (!quotes || !family) return;
    setOfferTitle((prev) => prev.trim() || family.familyTitle);
    setCreatedOffer(null);
    setOfferModalOpen(true);
    setBundlePopoverOpen(false);
  }

  async function handleSaveSingleOffer() {
    if (!family) return;
    const quotes = await ensureSelectedPricesLoaded();
    if (!quotes) return;

    const title = offerTitle.trim();
    if (!title) {
      setError('Offer title is required.');
      return;
    }

    setSavingOffer(true);
    setError(null);
    try {
      const variants = selectedVariants.map((v) =>
        toOfferVariantSnapshot(v, quotes[v.externalProductUid]!),
      );
      const res = await fetch('/api/merchandising/offers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title,
          provider: family.provider,
          catalogUid: family.catalogUid,
          externalFamilyKey: family.familyKey,
          country: normalizedCountry,
          currency: normalizedCurrency,
          familyName: family.familyTitle,
          brand: family.brand,
          printPlacementLabel: family.printPlacementLabel,
          fabricSummary: family.fabricSummary,
          familyAttributes: family.familyAttributes,
          variantAxes: family.variantAxes,
          variants,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as
        | ProductOfferDto
        | { message?: string };
      if (!res.ok) {
        setError(
          ('message' in body && body.message) ||
            'Failed to save Single Product Offer.',
        );
        return;
      }
      setCreatedOffer(body as ProductOfferDto);
      setOfferModalOpen(false);
    } catch {
      setError('Network error while saving Single Product Offer.');
    } finally {
      setSavingOffer(false);
    }
  }

  async function handleOpenBundlePopover() {
    const quotes = await ensureSelectedPricesLoaded();
    if (!quotes || !family) return;

    setOfferModalOpen(false);
    setBundleToast(null);
    setBundleItemLabel((prev) => prev.trim() || family.familyTitle);
    setBundlePopoverOpen(true);
    setLoadingBundles(true);
    try {
      const params = new URLSearchParams({
        country: normalizedCountry,
        currency: normalizedCurrency,
        limit: '50',
        offset: '0',
      });
      const res = await fetch(`/api/merchandising/bundles?${params.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const body = (await res.json()) as PaginatedProductBundlesResponseDto;
        setMatchingBundles(body.items);
        if (body.items.length > 0) {
          setBundleTargetMode('existing');
          setSelectedBundleId(body.items[0]!.id);
        } else {
          setBundleTargetMode('new');
        }
      }
    } finally {
      setLoadingBundles(false);
    }
  }

  async function handleConfirmAddToBundle() {
    if (!family) return;
    const quotes = await ensureSelectedPricesLoaded();
    if (!quotes) return;

    const itemPayload = {
      label: bundleItemLabel.trim() || family.familyTitle,
      quantity: Math.max(1, Math.floor(bundleItemQty || 1)),
      provider: family.provider,
      catalogUid: family.catalogUid,
      externalFamilyKey: family.familyKey,
      country: normalizedCountry,
      currency: normalizedCurrency,
      familyName: family.familyTitle,
      brand: family.brand,
      printPlacementLabel: family.printPlacementLabel,
      fabricSummary: family.fabricSummary,
      familyAttributes: family.familyAttributes,
      variantAxes: family.variantAxes,
      variants: selectedVariants.map((v) =>
        toOfferVariantSnapshot(v, quotes[v.externalProductUid]!),
      ),
    };

    setSavingBundle(true);
    setError(null);
    try {
      let res: Response;
      if (bundleTargetMode === 'new') {
        const title = newBundleTitle.trim();
        if (!title) {
          setError('New bundle title is required.');
          setSavingBundle(false);
          return;
        }
        res = await fetch('/api/merchandising/bundles', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            title,
            country: normalizedCountry,
            currency: normalizedCurrency,
            initialItem: itemPayload,
          }),
        });
      } else {
        if (!selectedBundleId) {
          setError('Select an existing bundle or create a new one.');
          setSavingBundle(false);
          return;
        }
        res = await fetch(
          `/api/merchandising/bundles/${encodeURIComponent(selectedBundleId)}/items`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(itemPayload),
          },
        );
      }

      const body = (await res.json().catch(() => ({}))) as
        | ProductBundleDto
        | { message?: string };
      if (!res.ok) {
        setError(
          ('message' in body && body.message) || 'Failed to add product to bundle.',
        );
        return;
      }

      const savedBundle = body as ProductBundleDto;
      setBundlePopoverOpen(false);
      setNewBundleTitle('');
      setBundleToast({
        bundleId: savedBundle.id,
        bundleTitle: savedBundle.title,
        itemLabel: itemPayload.label,
      });
    } catch {
      setError('Network error while adding product to bundle.');
    } finally {
      setSavingBundle(false);
    }
  }

  if (loadingFamily) {
    return (
      <div className="space-y-4">
        <Link
          href={`/raw-products?country=${encodeURIComponent(normalizedCountry)}&currency=${encodeURIComponent(normalizedCurrency)}`}
          className="text-xs font-medium text-emerald-400 hover:underline"
        >
          &larr; Back to Raw Products
        </Link>
        <div className="h-64 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
      </div>
    );
  }

  if (!family) {
    return (
      <div className="space-y-4">
        <Link
          href="/raw-products"
          className="text-xs font-medium text-emerald-400 hover:underline"
        >
          &larr; Back to Raw Products
        </Link>
        <div className="rounded-xl border border-rose-800 bg-rose-950/30 p-6 text-sm text-rose-200">
          {familyLoadError ?? 'Product family could not be loaded.'}
        </div>
      </div>
    );
  }

  const displaySwatch = activeSwatch ?? colorOptions[0] ?? null;
  const readinessStatus = blankReadiness?.status ?? 'SVG_FALLBACK';
  const calibrateHref =
    `/studio/blanks?blankFamilyKey=${encodeURIComponent(family.familyKey)}` +
    `&category=${encodeURIComponent(family.inferredCategory)}` +
    `&title=${encodeURIComponent(family.familyTitle)}`;

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <Link
            href={`/raw-products?country=${encodeURIComponent(normalizedCountry)}&currency=${encodeURIComponent(normalizedCurrency)}`}
            className="text-xs font-medium text-emerald-400 hover:underline"
          >
            &larr; Back to Raw Products
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-white">
            {family.familyTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {family.provider.toUpperCase()} &bull; Catalog:{' '}
            <code>{family.catalogUid}</code> &bull; {family.totalVariants}{' '}
            active supplier variants &bull;{' '}
            <a
              href={family.supplierUrl}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-400 underline hover:text-emerald-300"
            >
              View on Gelato ↗
            </a>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="detail-blank-readiness-badge"
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              readinessStatus === 'PHOTOREAL_READY'
                ? 'bg-emerald-500/15 text-emerald-300'
                : readinessStatus === 'PARTIAL'
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-slate-800 text-slate-300'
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
            className="rounded-md border border-emerald-700/70 bg-emerald-950/40 px-3 py-1 text-xs font-semibold text-emerald-300 hover:border-emerald-500 hover:text-emerald-200"
          >
            Calibrate Blank &rarr;
          </Link>
          <span className="rounded-full border border-sky-700/60 bg-sky-950/40 px-3 py-1 text-xs font-semibold text-sky-300">
            Live Preview (Not Saved)
          </span>
        </div>
      </div>

      {blankReadiness && blankReadiness.missingPatternColorSlugs.length > 0 ? (
        <div
          data-testid="detail-missing-pattern-warning"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-600/60 bg-amber-950/40 px-4 py-2.5 text-xs text-amber-200"
        >
          <span>
            Patterned colorway(s) missing exact photo:{' '}
            <strong>{blankReadiness.missingPatternColorSlugs.join(', ')}</strong>. Upload an exact
            blank photo to avoid SVG fallback.
          </span>
          <Link
            href={`${calibrateHref}&textilePattern=PATTERNED&tintMode=NONE&colorSlug=${encodeURIComponent(blankReadiness.missingPatternColorSlugs[0] ?? '')}`}
            className="font-semibold text-amber-300 underline hover:text-amber-100"
          >
            Upload Exact Photo &rarr;
          </Link>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      ) : null}

      {createdOffer ? (
        <div
          data-testid="offer-created-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-700 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200"
        >
          <span>
            Saved Single Product Offer <strong>{createdOffer.title}</strong> (
            {createdOffer.variants.length} variants · {createdOffer.country}/
            {createdOffer.currency}).
          </span>
          <div className="flex items-center gap-3">
            <Link
              href={`/offers/${createdOffer.id}`}
              className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Open Offer →
            </Link>
            <Link
              href="/offers"
              className="text-xs font-medium text-emerald-300 underline"
            >
              View All Offers
            </Link>
          </div>
        </div>
      ) : null}

      {bundleToast ? (
        <div
          data-testid="bundle-added-toast"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-700 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200"
        >
          <span>
            Added <strong>{bundleToast.itemLabel}</strong> to bundle{' '}
            <strong>{bundleToast.bundleTitle}</strong>.
          </span>
          <div className="flex items-center gap-3">
            <Link
              href={`/raw-products?country=${encodeURIComponent(normalizedCountry)}&currency=${encodeURIComponent(normalizedCurrency)}`}
              className="rounded border border-emerald-600 px-3 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-900/40"
            >
              Continue Browsing
            </Link>
            <Link
              href={`/bundles/${bundleToast.bundleId}`}
              className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Open Bundle →
            </Link>
          </div>
        </div>
      ) : null}

      {/* Hero Preview + POD Specifications */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70 lg:col-span-4">
          <ProductFamilyVisual
            category={family.inferredCategory}
            provider={family.provider}
            catalogUid={family.catalogUid}
            title={family.familyTitle}
            activeColorHex={displaySwatch?.hex ?? null}
            activeColorName={displaySwatch?.name ?? null}
            printPlacementLabel={family.printPlacementLabel}
          />
          {colorOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 p-3">
              {colorOptions.map((color) => {
                const hex = resolveSwatchHex(color.name, color.hex);
                const isActive =
                  displaySwatch?.name.toLowerCase() === color.name.toLowerCase();
                return (
                  <button
                    key={color.name}
                    type="button"
                    title={color.name}
                    onClick={() => setActiveSwatch(color)}
                    className={`h-5 w-5 rounded-full border transition ${
                      isActive
                        ? 'scale-110 border-white ring-2 ring-emerald-400'
                        : 'border-slate-600 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          ) : null}
        </div>

        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-8">
          <h2 className="text-sm font-semibold text-white">
            POD Product Specifications
          </h2>
          <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <dt className="text-slate-400">Brand / SKU</dt>
              <dd className="mt-1 font-semibold text-white">
                {family.brand ?? 'Unbranded / House'}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <dt className="text-slate-400">Print Placement</dt>
              <dd className="mt-1 font-semibold text-emerald-300">
                {family.printPlacementLabel ?? 'Standard'}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <dt className="text-slate-400">Fabric / Material</dt>
              <dd className="mt-1 font-semibold text-white">
                {family.fabricSummary ?? 'See attributes'}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <dt className="text-slate-400">Unit Weight</dt>
              <dd className="mt-1 font-semibold text-white">
                {weightSummary ?? 'N/A'}
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Shared Family Attributes
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {Object.entries(family.familyAttributes).map(([k, v]) => (
                <span
                  key={k}
                  className="rounded border border-slate-800 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300"
                >
                  {k}: <strong className="text-white">{v}</strong>
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Target Market Bar ABOVE Matrix */}
      <section
        data-testid="target-market-bar"
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Target Market
          </span>
          <div className="flex flex-wrap gap-1.5">
            {MARKET_PRESETS.map((m) => {
              const active =
                normalizedCountry === m.country &&
                normalizedCurrency === m.currency;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleMarketChange(m.country, m.currency)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-xs text-slate-400">
              Country
              <input
                aria-label="Target Country"
                type="text"
                maxLength={2}
                value={country}
                onChange={(e) => handleMarketChange(e.target.value, currency)}
                className="w-14 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-center text-xs uppercase text-white"
              />
            </label>
            <label className="flex items-center gap-1 text-xs text-slate-400">
              Currency
              <input
                aria-label="Target Currency"
                type="text"
                maxLength={3}
                value={currency}
                onChange={(e) => handleMarketChange(country, e.target.value)}
                className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-center text-xs uppercase text-white"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canOperate ? (
            <>
              <button
                type="button"
                data-testid="load-prices-button"
                disabled={Boolean(priceProgress) || selectedVariants.length === 0}
                onClick={() => void handleLoadPricesClick(false)}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {priceProgress
                  ? `Loaded ${priceProgress.done}/${priceProgress.total} prices...`
                  : unpricedSelectedVariants.length === 0 &&
                      selectedVariants.length > 0
                    ? `✓ All ${selectedVariants.length} Selected Prices Loaded (${normalizedCountry} · ${normalizedCurrency})`
                    : `Load Prices for ${unpricedSelectedVariants.length} Selected (${normalizedCountry} · ${normalizedCurrency})`}
              </button>
              {selectedVariants.length > 0 &&
              unpricedSelectedVariants.length === 0 ? (
                <button
                  type="button"
                  disabled={Boolean(priceProgress)}
                  onClick={() => void handleLoadPricesClick(true)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                >
                  Refresh Prices
                </button>
              ) : null}
            </>
          ) : (
            <span className="text-xs text-slate-400">
              Read-only viewer mode (operator role required to load prices or save)
            </span>
          )}
        </div>
      </section>

      {selectedUnavailableVariants.length > 0 ? (
        <div
          data-testid="market-availability-warning"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
        >
          <span>
            <strong>Market Availability Warning ({normalizedCountry}):</strong>{' '}
            {selectedUnavailableVariants.length} selected variant(s) are unavailable
            for fulfillment in {normalizedCountry}.
          </span>
          <button
            type="button"
            onClick={() =>
              setSelectionMap((prev) => {
                const next = { ...prev };
                for (const v of selectedUnavailableVariants) {
                  next[v.externalProductUid] = false;
                }
                return next;
              })
            }
            className="rounded border border-amber-500/50 px-2.5 py-1 font-semibold text-amber-100 hover:bg-amber-500/20"
          >
            Deselect Unavailable
          </button>
        </div>
      ) : allUnavailableVariants.length > 0 ? (
        <div
          data-testid="market-availability-notice"
          className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-2 text-xs text-amber-200/90"
        >
          <strong>Market Availability ({normalizedCountry}):</strong>{' '}
          {allUnavailableVariants.length} of {family.variants.length} variant(s) are
          unavailable in {normalizedCountry} and were left unchecked.
        </div>
      ) : null}

      {/* Variant Selection Matrix */}
      <section
        data-testid="variant-selection-matrix"
        className="rounded-xl border border-slate-800 bg-slate-900/60 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Variant Matrix ({selectedVariants.length}/{family.variants.length}{' '}
              selected)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Available variants in {normalizedCountry} are pre-selected. Click any
              color row or size column header to toggle the entire row or column.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={hideUnavailable}
              onChange={(e) => setHideUnavailable(e.target.checked)}
            />
            Hide unavailable in {normalizedCountry}
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={selectCoreSizes}
            className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:border-emerald-500/60"
          >
            Core S–XL
          </button>
          <button
            type="button"
            onClick={() =>
              setSelectionMap(
                buildDefaultSelectionMap(family.variants, normalizedCountry),
              )
            }
            className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:border-emerald-500/60"
          >
            Select All Available ({normalizedCountry})
          </button>
          <button
            type="button"
            onClick={() => {
              const next: Record<string, boolean> = {};
              for (const v of family.variants) next[v.externalProductUid] = false;
              setSelectionMap(next);
            }}
            className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:text-white"
          >
            Clear All
          </button>
        </div>

        {matrixModel ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4">
                    {matrixModel.rowAxis} \ {matrixModel.colAxis}
                  </th>
                  {matrixModel.colValues.map((col) => (
                    <th key={col} className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => toggleMatrixCol(col)}
                        title={`Toggle column ${col}`}
                        className="rounded px-2 py-1 font-semibold uppercase text-slate-300 transition hover:bg-slate-800 hover:text-emerald-300"
                      >
                        {col}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {matrixModel.rowValues.map((row) => {
                  const swatch = matrixModel.rowSwatchMap.get(row);
                  return (
                    <tr key={row}>
                      <td className="py-2 pr-4">
                        <button
                          type="button"
                          onClick={() => toggleMatrixRow(row)}
                          title={`Toggle row ${row}`}
                          className="flex items-center gap-2 rounded px-1.5 py-1 font-medium text-white transition hover:bg-slate-800 hover:text-emerald-300"
                        >
                          <span
                            className="inline-block h-3.5 w-3.5 rounded-full border border-slate-600"
                            style={{
                              backgroundColor: resolveSwatchHex(row, swatch),
                            }}
                          />
                          <span>{row}</span>
                        </button>
                      </td>
                      {matrixModel.colValues.map((col) => {
                        const cell = matrixModel.cellMap.get(`${row}::${col}`);
                        if (!cell) {
                          return (
                            <td
                              key={col}
                              className="px-2 py-2 text-center text-slate-600"
                            >
                              —
                            </td>
                          );
                        }
                        const checked = Boolean(
                          selectionMap[cell.externalProductUid],
                        );
                        const avail = isAvailableInCountry(
                          cell,
                          normalizedCountry,
                        );
                        const quote = activeMarketPrices[cell.externalProductUid];
                        const isMissingPrice = Boolean(
                          activeMarketMissing[cell.externalProductUid],
                        );
                        return (
                          <td key={col} className="px-2 py-2 text-center">
                            <label
                              className={`inline-flex cursor-pointer flex-col items-center gap-0.5 rounded border px-2 py-1 transition ${
                                checked
                                  ? 'border-emerald-600/70 bg-emerald-950/30'
                                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                aria-label={`Select ${cell.title}`}
                                onChange={(e) =>
                                  setSelectionMap((prev) => ({
                                    ...prev,
                                    [cell.externalProductUid]: e.target.checked,
                                  }))
                                }
                              />
                              <span
                                className={`text-[10px] ${
                                  quote
                                    ? 'font-semibold text-emerald-300'
                                    : isMissingPrice
                                      ? 'text-rose-300'
                                      : 'text-slate-400'
                                }`}
                              >
                                {quote
                                  ? formatMoney(
                                      quote.unitCostCents,
                                      quote.currency,
                                    )
                                  : isMissingPrice
                                    ? 'No price'
                                    : 'Unpriced'}
                              </span>
                              {!avail ? (
                                <span
                                  className="text-[10px] font-semibold text-amber-300"
                                  title={`Unavailable in ${normalizedCountry}`}
                                >
                                  ⚠ {normalizedCountry}
                                </span>
                              ) : null}
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {family.variants
              .filter(
                (v) =>
                  !hideUnavailable ||
                  isAvailableInCountry(v, normalizedCountry),
              )
              .map((v) => {
                const checked = Boolean(selectionMap[v.externalProductUid]);
                const avail = isAvailableInCountry(v, normalizedCountry);
                const quote = activeMarketPrices[v.externalProductUid];
                return (
                  <label
                    key={v.externalProductUid}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        aria-label={`Select ${v.title}`}
                        onChange={(e) =>
                          setSelectionMap((prev) => ({
                            ...prev,
                            [v.externalProductUid]: e.target.checked,
                          }))
                        }
                      />
                      <span className="text-white">{v.title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-emerald-300">
                        {quote
                          ? formatMoney(quote.unitCostCents, quote.currency)
                          : 'Unpriced'}
                      </span>
                      {!avail ? (
                        <span className="text-[10px] text-amber-300">
                          ⚠ {normalizedCountry}
                        </span>
                      ) : null}
                    </div>
                  </label>
                );
              })}
          </div>
        )}
      </section>

      {/* Commit Summary & Actions */}
      <section
        data-testid="commit-bar"
        className="sticky bottom-4 z-10 rounded-xl border border-slate-700 bg-slate-950/95 p-4 shadow-2xl backdrop-blur"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-white">
              {selectedVariants.length} variants selected &bull;{' '}
              {normalizedCountry} / {normalizedCurrency}
            </p>
            <p className="text-slate-400">
              {selectedPriceSummary
                ? `Base unit cost (excl. shipping): ${
                    selectedPriceSummary.min === selectedPriceSummary.max
                      ? formatMoney(selectedPriceSummary.min, normalizedCurrency)
                      : `${formatMoney(selectedPriceSummary.min, normalizedCurrency)} – ${formatMoney(selectedPriceSummary.max, normalizedCurrency)}`
                  } (${selectedPriceSummary.pricedCount}/${selectedVariants.length} priced)`
                : 'Base unit cost (excl. shipping): load prices or commit to auto-fetch'}
            </p>
          </div>

          {canOperate ? (
            <div className="relative flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={selectedVariants.length === 0 || Boolean(priceProgress)}
                onClick={() => void handleOpenOfferModal()}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                Save as Single Product Offer
              </button>
              <button
                type="button"
                disabled={selectedVariants.length === 0 || Boolean(priceProgress)}
                onClick={() => void handleOpenBundlePopover()}
                className="rounded-lg border border-emerald-500/70 bg-emerald-950/60 px-4 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-900/60 disabled:opacity-50"
              >
                Add to Bundle ▾
              </button>

              {offerModalOpen ? (
                <div
                  data-testid="save-offer-popover"
                  className="absolute bottom-12 right-0 z-20 w-80 rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl"
                >
                  <h3 className="text-sm font-semibold text-white">
                    Save Single Product Offer
                  </h3>
                  <label className="mt-3 block text-xs text-slate-300">
                    Offer Title
                    <input
                      type="text"
                      value={offerTitle}
                      onChange={(e) => setOfferTitle(e.target.value)}
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    />
                  </label>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOfferModalOpen(false)}
                      className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingOffer}
                      onClick={() => void handleSaveSingleOffer()}
                      className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {savingOffer ? 'Saving...' : 'Confirm Save Offer'}
                    </button>
                  </div>
                </div>
              ) : null}

              {bundlePopoverOpen ? (
                <div
                  data-testid="add-to-bundle-popover"
                  className="absolute bottom-12 right-0 z-20 w-96 rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl"
                >
                  <h3 className="text-sm font-semibold text-white">
                    Add to Bundle ({normalizedCountry} · {normalizedCurrency})
                  </h3>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={matchingBundles.length === 0}
                      onClick={() => setBundleTargetMode('existing')}
                      className={`flex-1 rounded px-2.5 py-1 text-xs font-medium ${
                        bundleTargetMode === 'existing'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-700 text-slate-300 disabled:opacity-40'
                      }`}
                    >
                      Existing ({matchingBundles.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBundleTargetMode('new')}
                      className={`flex-1 rounded px-2.5 py-1 text-xs font-medium ${
                        bundleTargetMode === 'new'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-700 text-slate-300'
                      }`}
                    >
                      + Create New Bundle
                    </button>
                  </div>

                  {loadingBundles ? (
                    <p className="mt-3 text-xs text-slate-400">
                      Loading matching-market bundles...
                    </p>
                  ) : bundleTargetMode === 'existing' ? (
                    <label className="mt-3 block text-xs text-slate-300">
                      Select Bundle
                      <select
                        value={selectedBundleId}
                        onChange={(e) => setSelectedBundleId(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      >
                        {matchingBundles.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.title} ({b.items.length} items)
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="mt-3 block text-xs text-slate-300">
                      New Bundle Title
                      <input
                        type="text"
                        placeholder="e.g. Spring Merch Box"
                        value={newBundleTitle}
                        onChange={(e) => setNewBundleTitle(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      />
                    </label>
                  )}

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <label className="col-span-2 block text-xs text-slate-300">
                      Item Label
                      <input
                        type="text"
                        value={bundleItemLabel}
                        onChange={(e) => setBundleItemLabel(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      />
                    </label>
                    <label className="block text-xs text-slate-300">
                      Qty
                      <input
                        type="number"
                        min={1}
                        value={bundleItemQty}
                        onChange={(e) =>
                          setBundleItemQty(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      />
                    </label>
                  </div>

                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setBundlePopoverOpen(false)}
                      className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingBundle}
                      onClick={() => void handleConfirmAddToBundle()}
                      className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {savingBundle ? 'Adding...' : 'Confirm Add to Bundle'}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

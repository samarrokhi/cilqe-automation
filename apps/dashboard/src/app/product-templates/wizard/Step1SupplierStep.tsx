'use client';

import type {
  BlankCategory,
  CatalogFamilyVariantsResponseDto,
  CatalogPrintConfigOptionDto,
  CatalogPrintTechnique,
  CatalogSearchFamilyPreviewDto,
  CatalogSearchResponseDto,
  CatalogSearchSortBy,
  CatalogVariantPriceQuoteDto,
  CatalogVariantPricesResponseDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
  ProviderId,
  ResolveSupplierProductResponseDto,
  TemplateVariantSnapshotDto,
} from '@cilqe/generated-types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ProductFamilyVisual, resolveSwatchHex } from '@/components/ProductFamilyVisual';
import {
  buildPaginationPages,
  classifySupplierIdInput,
  deriveAssetChecklistSlots,
  extractDistinctColors,
  extractDistinctSizes,
  extractPhysicalBlankKeyClient,
  extractVariantColor,
  extractVariantSize,
  formatBlankAttributeToken,
  formatSizeRangeClient,
  partitionPrintConfigs,
  stripBrandPrefixFromTitle,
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
  readonly brand: string | null;
  readonly printPlacementLabel: string | null;
  readonly fabricSummary: string | null;
  readonly familyAttributes?: Record<string, string>;
  readonly variants: readonly TemplateVariantSnapshotDto[];
  readonly onSelectFamily: (payload: SelectedSupplierFamilyPayload) => void;
  readonly onChangeVariants: (variants: TemplateVariantSnapshotDto[]) => void;
}

type PickerMode = 'browse' | 'by-id';
type PageSizeOption = 12 | 24;

interface ResolvedProductContext {
  readonly matchedProductUid: string;
  readonly matchedColor: string;
  readonly matchedSize: string;
  readonly fallbackSingleVariant: boolean;
  readonly totalFamilyVariants: number;
  readonly scope: 'all' | 'matched-color';
}

const POPULAR_CATEGORY_PILLS = [
  { uid: 't-shirts', label: 'T-shirts' },
  { uid: 'hoodies', label: 'Hoodies' },
  { uid: 'sweatshirts', label: 'Sweatshirts' },
  { uid: 'mugs', label: 'Mugs' },
  { uid: 'posters', label: 'Posters' },
  { uid: 'tote-bags', label: 'Tote Bags' },
] as const;

const APPAREL_DTG_CATALOGS = new Set([
  't-shirts',
  'hoodies',
  'sweatshirts',
  'polos',
  'tank-tops',
  'long-sleeves',
]);

const FACET_PRIORITY = [
  { uid: 'ApparelManufacturer', label: 'Brand' },
  { uid: 'GarmentCut', label: 'Fit / Cut' },
  { uid: 'GarmentQuality', label: 'Quality' },
  { uid: 'GarmentSubcategory', label: 'Style' },
  { uid: 'MugMaterial', label: 'Material' },
  { uid: 'PaperType', label: 'Paper' },
] as const;

const SORT_OPTIONS: ReadonlyArray<{ id: CatalogSearchSortBy; label: string }> = [
  { id: 'default', label: 'Recommended (Branded First)' },
  { id: 'brand_asc', label: 'Brand (A–Z)' },
  { id: 'most_colors', label: 'Most Colors' },
  { id: 'most_variants', label: 'Most SKUs' },
];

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
  brand,
  printPlacementLabel,
  fabricSummary,
  familyAttributes,
  variants,
  onSelectFamily,
  onChangeVariants,
}: Step1SupplierStepProps) {
  const catalogSectionRef = useRef<HTMLElement | null>(null);

  const [pickerMode, setPickerMode] = useState<PickerMode>('browse');
  const [pickerOpen, setPickerOpen] = useState<boolean>(() => !externalFamilyKey);

  const [catalogs, setCatalogs] = useState<ProviderCatalogSummaryDto[]>([]);
  const [activeCatalogUid, setActiveCatalogUid] = useState(catalogUid || 't-shirts');
  const [catalogDetail, setCatalogDetail] = useState<ProviderCatalogDetailDto | null>(null);
  const [attributeFilters, setAttributeFilters] = useState<Record<string, string[]>>({
    ProductStatus: ['activated'],
  });
  const [printTechnique, setPrintTechnique] = useState<CatalogPrintTechnique>(() =>
    APPAREL_DTG_CATALOGS.has(catalogUid || 't-shirts') ? 'dtg' : 'all',
  );
  const [sortBy, setSortBy] = useState<CatalogSearchSortBy>('default');
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(12);
  const [families, setFamilies] = useState<CatalogSearchFamilyPreviewDto[]>([]);
  const [totalFamilies, setTotalFamilies] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [searchRevision, setSearchRevision] = useState(0);
  const [loadingCatalogs, setLoadingCatalogs] = useState(false);
  const [loadingFamilyUid, setLoadingFamilyUid] = useState<string | null>(null);

  // By Supplier Product ID state
  const [productIdInput, setProductIdInput] = useState('');
  const [resolvingProductId, setResolvingProductId] = useState(false);
  const [idGuidance, setIdGuidance] = useState<string | null>(null);
  const [skuSearchResults, setSkuSearchResults] = useState<CatalogSearchFamilyPreviewDto[] | null>(
    null,
  );
  const [resolvedContext, setResolvedContext] = useState<ResolvedProductContext | null>(null);

  // Variant curation, print placement switching & live cost preview state
  const [allLoadedVariants, setAllLoadedVariants] = useState<TemplateVariantSnapshotDto[]>(
    () => [...variants],
  );
  const [availablePrintConfigs, setAvailablePrintConfigs] = useState<
    CatalogPrintConfigOptionDto[]
  >([]);
  const [switchingPrintKey, setSwitchingPrintKey] = useState<string | null>(null);
  const [marketId, setMarketId] = useState<string>('DE-EUR');
  const [previewQuotes, setPreviewQuotes] = useState<CatalogVariantPriceQuoteDto[]>([]);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMarket = useMemo(
    () => MARKET_PRESETS.find((m) => m.id === marketId) ?? MARKET_PRESETS[0],
    [marketId],
  );

  // Debounce search input without causing extra effect loops
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        const next = searchText.trim();
        if (prev !== next) {
          setPage(1);
        }
        return next;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  // Sync full variant pool when resuming an existing template draft
  useEffect(() => {
    setAllLoadedVariants((prev) => {
      if (prev.length >= variants.length && prev.length > 0) return prev;
      return [...variants];
    });
  }, [variants]);

  // Lazily hydrate availablePrintConfigs & full variant pool when resuming an existing draft
  useEffect(() => {
    if (!externalFamilyKey || !familyAttributes || Object.keys(familyAttributes).length === 0) {
      return;
    }
    if (availablePrintConfigs.length > 0) return;

    let active = true;
    async function hydrateExistingFamily() {
      const res = await fetch(
        `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(catalogUid)}/family-variants`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            familyKey: externalFamilyKey,
            familyAttributes,
          }),
        },
      ).catch(() => null);
      if (!active || !res?.ok) return;
      const detail = (await res.json().catch(() => null)) as CatalogFamilyVariantsResponseDto | null;
      if (!active || !detail) return;
      if (detail.availablePrintConfigs && detail.availablePrintConfigs.length > 0) {
        setAvailablePrintConfigs(detail.availablePrintConfigs);
      }
      const activeOnly = detail.variants.filter((v) => v.status === 'ACTIVE');
      const pool = (activeOnly.length > 0 ? activeOnly : detail.variants).map(
        toTemplateVariantSnapshot,
      );
      if (pool.length > variants.length) {
        setAllLoadedVariants(pool);
      }
    }
    void hydrateExistingFamily();
    return () => {
      active = false;
    };
  }, [
    provider,
    catalogUid,
    externalFamilyKey,
    familyAttributes,
    availablePrintConfigs.length,
    variants.length,
  ]);

  // Load provider catalog list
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

  // Load attribute schema for the active catalog
  useEffect(() => {
    if (!activeCatalogUid) return;
    let active = true;
    setCatalogDetail(null);
    async function loadDetail() {
      const res = await fetch(
        `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(activeCatalogUid)}`,
        { cache: 'no-store' },
      ).catch(() => null);
      if (!active) return;
      if (!res?.ok) {
        setCatalogDetail(null);
        return;
      }
      const detail = (await res.json()) as ProviderCatalogDetailDto;
      if (active) {
        setCatalogDetail(detail);
      }
    }
    void loadDetail();
    return () => {
      active = false;
    };
  }, [provider, activeCatalogUid]);

  const hasGarmentPrintFacet = useMemo(
    () => Boolean(catalogDetail?.attributes.some((a) => a.attributeUid === 'GarmentPrint')),
    [catalogDetail],
  );

  const serverFiltersKey = useMemo(() => {
    const cleaned: Record<string, string[]> = { ProductStatus: ['activated'] };
    for (const [k, vals] of Object.entries(attributeFilters)) {
      if (vals.length > 0) cleaned[k] = vals;
    }
    return JSON.stringify(cleaned);
  }, [attributeFilters]);

  const browseInputKind = useMemo(() => classifySupplierIdInput(searchText), [searchText]);

  // Fetch full-catalog physical blanks for the current page
  useEffect(() => {
    if (!activeCatalogUid) return;
    const controller = new AbortController();
    const parsedFilters = JSON.parse(serverFiltersKey) as Record<string, string[]>;
    const offset = (page - 1) * pageSize;
    const effectiveSearch =
      browseInputKind === 'GELATO_PRODUCT_UID' ||
      browseInputKind === 'GELATO_TEMPLATE_UUID' ||
      browseInputKind === 'GELATO_URL'
        ? undefined
        : debouncedSearch || undefined;

    async function searchPhysicalBlanks() {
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
              attributeFilters: parsedFilters,
              groupBy: 'physical_blank',
              printTechnique,
              ...(effectiveSearch ? { search: effectiveSearch } : {}),
              sortBy,
              limit: pageSize,
              offset,
            }),
          },
        );
        if (controller.signal.aborted) return;
        const raw = (await res.json().catch(() => ({}))) as
          | CatalogSearchResponseDto
          | { message?: string };
        if (!res.ok) {
          setFamilies([]);
          setTotalFamilies(0);
          setHasMore(false);
          setError(('message' in raw && raw.message) || 'Unable to load supplier catalog products.');
          return;
        }
        const body = raw as CatalogSearchResponseDto;
        setFamilies(body.families);
        setTotalFamilies(body.totalFamilies ?? body.families.length);
        setHasMore(Boolean(body.hasMore));
      } catch {
        if (!controller.signal.aborted) {
          setFamilies([]);
          setTotalFamilies(0);
          setHasMore(false);
          setError('Unable to load supplier catalog products.');
        }
      } finally {
        if (!controller.signal.aborted) setLoadingCatalogs(false);
      }
    }
    void searchPhysicalBlanks();
    return () => {
      controller.abort();
    };
  }, [
    provider,
    activeCatalogUid,
    serverFiltersKey,
    printTechnique,
    debouncedSearch,
    browseInputKind,
    sortBy,
    page,
    pageSize,
    searchRevision,
  ]);

  const categoryPills = useMemo(() => {
    if (catalogs.length === 0) {
      return POPULAR_CATEGORY_PILLS.slice(0, 4);
    }
    const available = POPULAR_CATEGORY_PILLS.filter((p) =>
      catalogs.some((c) => c.catalogUid === p.uid),
    );
    return available.length > 0 ? available : catalogs.slice(0, 6).map((c) => ({ uid: c.catalogUid, label: c.title }));
  }, [catalogs]);

  const availableFacetControls = useMemo(() => {
    if (!catalogDetail) return [];
    const controls: Array<{
      uid: string;
      label: string;
      values: ProviderCatalogDetailDto['attributes'][number]['values'];
    }> = [];
    for (const preset of FACET_PRIORITY) {
      const attr = catalogDetail.attributes.find((a) => a.attributeUid === preset.uid);
      if (attr && attr.values.length > 0) {
        controls.push({ uid: attr.attributeUid, label: preset.label, values: attr.values });
      }
    }
    return controls.slice(0, 4);
  }, [catalogDetail]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
    for (const facet of availableFacetControls) {
      const valUid = attributeFilters[facet.uid]?.[0];
      if (!valUid) continue;
      const valTitle = facet.values.find((v) => v.valueUid === valUid)?.title ?? valUid;
      chips.push({
        key: `facet-${facet.uid}`,
        label: `${facet.label}: ${valTitle}`,
        onClear: () => {
          setPage(1);
          setAttributeFilters((prev) => {
            const next = { ...prev };
            delete next[facet.uid];
            return next;
          });
        },
      });
    }
    if (attributeFilters.ApparelManufacturerSKU?.[0]) {
      const sku = attributeFilters.ApparelManufacturerSKU[0]!;
      chips.push({
        key: 'facet-sku',
        label: `SKU: ${sku.toUpperCase()}`,
        onClear: () => {
          setPage(1);
          setAttributeFilters((prev) => {
            const next = { ...prev };
            delete next.ApparelManufacturerSKU;
            return next;
          });
        },
      });
    }
    if (debouncedSearch) {
      chips.push({
        key: 'search',
        label: `Search: "${debouncedSearch}"`,
        onClear: () => {
          setSearchText('');
          setDebouncedSearch('');
          setPage(1);
        },
      });
    }
    if (hasGarmentPrintFacet && printTechnique === 'embroidery') {
      chips.push({
        key: 'technique',
        label: 'Technique: Embroidery',
        onClear: () => {
          setPrintTechnique('dtg');
          setPage(1);
        },
      });
    }
    return chips;
  }, [availableFacetControls, attributeFilters, debouncedSearch, hasGarmentPrintFacet, printTechnique]);

  const selectedPhysicalBlankKey = useMemo(() => {
    if (!externalFamilyKey || !familyAttributes) return null;
    return extractPhysicalBlankKeyClient(catalogUid, familyAttributes);
  }, [externalFamilyKey, catalogUid, familyAttributes]);

  const totalPages = useMemo(() => {
    if (totalFamilies !== null) {
      return Math.max(1, Math.ceil(totalFamilies / pageSize));
    }
    return page + (hasMore ? 1 : 0);
  }, [totalFamilies, pageSize, page, hasMore]);

  const paginationPages = useMemo(
    () => buildPaginationPages(page, totalPages),
    [page, totalPages],
  );

  const rangeStart = families.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = families.length === 0 ? 0 : rangeStart + families.length - 1;

  function scrollToCatalogTop() {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function applyLoadedFamilyDetail(
    detail: CatalogFamilyVariantsResponseDto,
    options?: {
      matchedUid?: string;
      fallbackSingleVariant?: boolean;
      preserveColors?: Set<string>;
      preserveSizes?: Set<string>;
      keepPickerOpen?: boolean;
    },
  ) {
    const activeOnly = detail.variants.filter((v) => v.status === 'ACTIVE');
    const sourceList = activeOnly.length > 0 ? activeOnly : detail.variants;
    const allSnapshots = sourceList.map(toTemplateVariantSnapshot);
    setAllLoadedVariants(allSnapshots);
    setAvailablePrintConfigs(detail.availablePrintConfigs ?? []);
    setPreviewQuotes([]);

    let selectedSnapshots = allSnapshots;
    if (options?.preserveColors && options?.preserveSizes) {
      const filtered = allSnapshots.filter(
        (v) =>
          (options.preserveColors!.size === 0 ||
            options.preserveColors!.has(extractVariantColor(v).toLowerCase())) &&
          (options.preserveSizes!.size === 0 ||
            options.preserveSizes!.has(extractVariantSize(v).toLowerCase())),
      );
      if (filtered.length > 0) {
        selectedSnapshots = filtered;
      }
    }

    if (options?.matchedUid) {
      const matchedVariant =
        selectedSnapshots.find((v) => v.externalProductUid === options.matchedUid) ??
        selectedSnapshots[0];
      setResolvedContext({
        matchedProductUid: options.matchedUid,
        matchedColor: matchedVariant ? extractVariantColor(matchedVariant) : 'Default',
        matchedSize: matchedVariant ? extractVariantSize(matchedVariant) : 'One Size',
        fallbackSingleVariant: Boolean(options.fallbackSingleVariant),
        totalFamilyVariants: allSnapshots.length,
        scope: 'all',
      });
    } else {
      setResolvedContext(null);
    }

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
      variants: selectedSnapshots,
      loadedDetail: detail,
    });
    if (!options?.keepPickerOpen) {
      setPickerOpen(false);
    }
  }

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

      applyLoadedFamilyDetail(body as CatalogFamilyVariantsResponseDto);
    } finally {
      setLoadingFamilyUid(null);
    }
  }

  async function handleSwitchPrintConfig(opt: CatalogPrintConfigOptionDto) {
    if (opt.familyKey === externalFamilyKey || switchingPrintKey) return;
    setSwitchingPrintKey(opt.familyKey);
    setError(null);

    const hasSubsetCuration = variants.length > 0 && variants.length < poolForSelection.length;
    const preserveColors = hasSubsetCuration
      ? new Set(selectedColors.map((c) => c.name.toLowerCase()))
      : undefined;
    const preserveSizes = hasSubsetCuration
      ? new Set(selectedSizes.map((s) => s.toLowerCase()))
      : undefined;

    try {
      const res = await fetch(
        `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(catalogUid)}/family-variants`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            familyKey: opt.familyKey,
            familyAttributes: opt.familyAttributes,
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as
        | CatalogFamilyVariantsResponseDto
        | { message?: string };
      if (!res.ok) {
        setError(('message' in body && body.message) || 'Failed to switch print placement.');
        return;
      }

      applyLoadedFamilyDetail(body as CatalogFamilyVariantsResponseDto, {
        ...(preserveColors ? { preserveColors } : {}),
        ...(preserveSizes ? { preserveSizes } : {}),
        keepPickerOpen: pickerOpen,
      });
    } finally {
      setSwitchingPrintKey(null);
    }
  }

  async function resolveExactProductUid(rawUid: string) {
    const trimmed = rawUid.trim();
    if (!trimmed) return;
    setResolvingProductId(true);
    setError(null);
    setIdGuidance(null);
    setSkuSearchResults(null);
    try {
      const res = await fetch(`/api/catalog/providers/${provider}/products/resolve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          productUid: trimmed,
          ...(activeCatalogUid ? { catalogUid: activeCatalogUid } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as
        | ResolveSupplierProductResponseDto
        | { message?: string };
      if (!res.ok) {
        setError(
          ('message' in body && body.message) ||
            `Could not find supplier product "${trimmed}". Verify the Gelato productUid or switch to Browse Catalog.`,
        );
        return;
      }
      const resolved = body as ResolveSupplierProductResponseDto;
      setActiveCatalogUid(resolved.catalogUid);
      applyLoadedFamilyDetail(resolved.family, {
        matchedUid: resolved.matchedProductUid,
        fallbackSingleVariant: resolved.fallbackSingleVariant,
      });
    } finally {
      setResolvingProductId(false);
    }
  }

  async function searchByManufacturerSku(rawSku: string) {
    const trimmed = rawSku.trim();
    if (!trimmed) return;
    setResolvingProductId(true);
    setError(null);
    setIdGuidance(null);
    try {
      const skuAttr = catalogDetail?.attributes.find(
        (a) => a.attributeUid === 'ApparelManufacturerSKU',
      );
      const matchedVal = skuAttr?.values.find(
        (v) =>
          v.valueUid.toLowerCase() === trimmed.toLowerCase() ||
          v.title.toLowerCase() === trimmed.toLowerCase(),
      );
      const skuFilterVal = matchedVal?.valueUid ?? trimmed.toLowerCase();

      const res = await fetch(
        `/api/catalog/providers/${provider}/catalogs/${encodeURIComponent(activeCatalogUid)}/search`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            attributeFilters: {
              ProductStatus: ['activated'],
              ApparelManufacturerSKU: [skuFilterVal],
            },
            groupBy: 'physical_blank',
            printTechnique: 'all',
            limit: 24,
            offset: 0,
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as
        | CatalogSearchResponseDto
        | { message?: string };
      if (!res.ok) {
        setError(('message' in body && body.message) || 'Manufacturer SKU lookup failed.');
        return;
      }
      const searchData = body as CatalogSearchResponseDto;
      if (searchData.families.length === 1) {
        await handleChooseFamily(searchData.families[0]!);
        return;
      }
      if (searchData.families.length === 0) {
        setSkuSearchResults([]);
        setIdGuidance(
          `No active blanks matched SKU "${trimmed}" in ${activeCatalogUid}. Try switching the catalog above (e.g. Hoodies) or paste a full Gelato productUid.`,
        );
        return;
      }
      setSkuSearchResults(searchData.families);
    } finally {
      setResolvingProductId(false);
    }
  }

  async function handleResolveIdSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = productIdInput.trim();
    if (!raw) return;

    const kind = classifySupplierIdInput(raw);
    if (kind === 'GELATO_TEMPLATE_UUID') {
      setSkuSearchResults(null);
      setIdGuidance(
        'That looks like a Gelato Store Template UUID. Cilqe sources directly from Gelato Catalog v3 (ADR 0006) — paste a catalog productUid (e.g. apparel_product_gca_t-shirt_...) or a manufacturer style code (e.g. STTU200, 64000, 5000B).',
      );
      return;
    }
    if (kind === 'GELATO_URL') {
      setSkuSearchResults(null);
      setIdGuidance(
        'Gelato web URLs cannot be resolved directly because Gelato does not expose productUid in public URLs. Enter the manufacturer style code (e.g. 5000B, STTU200) or paste the catalog productUid.',
      );
      return;
    }
    if (kind === 'MANUFACTURER_SKU') {
      await searchByManufacturerSku(raw);
      return;
    }
    await resolveExactProductUid(raw);
  }

  function handleResolvedScopeChange(nextScope: 'all' | 'matched-color') {
    if (!resolvedContext) return;
    setResolvedContext({ ...resolvedContext, scope: nextScope });
    if (nextScope === 'all') {
      onChangeVariants([...allLoadedVariants]);
    } else {
      const colorLower = resolvedContext.matchedColor.toLowerCase();
      const colorMatches = allLoadedVariants.filter(
        (v) => extractVariantColor(v).toLowerCase() === colorLower,
      );
      if (colorMatches.length > 0) {
        onChangeVariants(colorMatches);
      }
    }
  }

  function handleSelectCatalog(nextCatalogUid: string) {
    if (nextCatalogUid === activeCatalogUid) return;
    setActiveCatalogUid(nextCatalogUid);
    setAttributeFilters({ ProductStatus: ['activated'] });
    setPrintTechnique(APPAREL_DTG_CATALOGS.has(nextCatalogUid) ? 'dtg' : 'all');
    setSearchText('');
    setDebouncedSearch('');
    setPage(1);
  }

  function handleResetFilters() {
    setSearchText('');
    setDebouncedSearch('');
    setAttributeFilters({ ProductStatus: ['activated'] });
    setPrintTechnique(hasGarmentPrintFacet ? 'dtg' : 'all');
    setSortBy('default');
    setPage(1);
  }

  function handleFacetChange(attributeUid: string, valueUid: string) {
    setPage(1);
    setAttributeFilters((prev) => {
      const next = { ...prev };
      if (!valueUid) {
        delete next[attributeUid];
      } else {
        next[attributeUid] = [valueUid];
      }
      return next;
    });
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setPage(nextPage);
    scrollToCatalogTop();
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

  const printConfigGroups = useMemo(
    () => partitionPrintConfigs(availablePrintConfigs, externalFamilyKey),
    [availablePrintConfigs, externalFamilyKey],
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

  function renderBlankCard(fam: CatalogSearchFamilyPreviewDto) {
    const attrs = fam.familyAttributes ?? {};
    const physKey = extractPhysicalBlankKeyClient(fam.catalogUid, attrs);
    const isSelected =
      Boolean(externalFamilyKey) &&
      (fam.familyKey === externalFamilyKey ||
        (selectedPhysicalBlankKey !== null && physKey === selectedPhysicalBlankKey));
    const isBusy = loadingFamilyUid === fam.familyKey;
    const isDisabled = Boolean(loadingFamilyUid);

    const cutLabel = formatBlankAttributeToken(attrs.GarmentCut);
    const qualityLabel = formatBlankAttributeToken(attrs.GarmentQuality);
    const sizeRangeLabel = formatSizeRangeClient(fam.sizeOptions);
    const cardTitle = stripBrandPrefixFromTitle(fam.familyTitle, fam.brand);

    const swatches =
      fam.colorOptions.length > 0
        ? fam.colorOptions.map((c) => ({
            name: c.name,
            hex: resolveSwatchHex(c.name, c.hex),
          }))
        : fam.colorSwatches.map((hex, i) => ({ name: `Color ${i + 1}`, hex }));

    return (
      <button
        key={fam.familyKey}
        type="button"
        disabled={isDisabled}
        data-testid="wizard-supplier-card"
        onClick={() => void handleChooseFamily(fam)}
        className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition ${
          isDisabled ? 'cursor-wait opacity-70' : 'cursor-pointer'
        } ${
          isSelected
            ? 'border-emerald-500 bg-emerald-950/30 ring-1 ring-emerald-500/40'
            : 'border-slate-800 bg-slate-950/75 hover:border-slate-600 hover:bg-slate-950'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-900">
            <ProductFamilyVisual
              compact
              category={fam.inferredCategory}
              provider={provider}
              catalogUid={fam.catalogUid}
              title={cardTitle}
              previewImageUrl={fam.previewImageUrl}
              activeColorHex={swatches[0]?.hex ?? null}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                  {fam.brand ?? 'Unbranded Blank'}
                </span>
                {cutLabel ? (
                  <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {cutLabel}
                  </span>
                ) : null}
                {qualityLabel ? (
                  <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {qualityLabel}
                  </span>
                ) : null}
              </div>

              {isSelected ? (
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                  Selected
                </span>
              ) : null}
            </div>

            <p className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-white">
              {isBusy ? 'Loading variants...' : cardTitle}
            </p>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
              <span>{fam.variantCount} SKUs</span>
              {sizeRangeLabel ? <span>&middot; {sizeRangeLabel}</span> : null}
              {fam.fabricSummary ? (
                <span className="truncate">&middot; {fam.fabricSummary}</span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
          <div className="flex min-w-0 items-center gap-2">
            {swatches.length > 0 ? (
              <div className="flex items-center -space-x-1">
                {swatches.slice(0, 8).map((sw) => (
                  <span
                    key={`${sw.name}-${sw.hex}`}
                    title={sw.name}
                    className="h-3.5 w-3.5 rounded-full border border-slate-900 ring-1 ring-slate-600/70"
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
                {swatches.length > 8 ? (
                  <span className="pl-2 text-[10px] text-slate-400">+{swatches.length - 8}</span>
                ) : null}
              </div>
            ) : null}
            <span className="text-[11px] text-slate-400">
              {swatches.length} {swatches.length === 1 ? 'color' : 'colors'}
            </span>
          </div>

          <span
            className={`shrink-0 text-[11px] font-medium ${
              isSelected ? 'text-emerald-300' : 'text-slate-300'
            }`}
          >
            {isBusy ? 'Loading...' : isSelected ? '✓ Selected' : 'Select →'}
          </span>
        </div>
      </button>
    );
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

      {/* Selected Supplier Summary Bar (when chosen & picker collapsed) */}
      {externalFamilyKey && !pickerOpen ? (
        <section
          data-testid="selected-supplier-summary"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-700/60 bg-emerald-950/20 p-4"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-emerald-700/50 bg-slate-900">
              <ProductFamilyVisual
                compact
                category={category}
                provider={provider}
                catalogUid={catalogUid}
                title={familyName}
                activeColorHex={colorPalette[0]?.hex ?? null}
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                  Selected Supplier Blank &middot; {brand ?? catalogUid}
                </span>
                {printPlacementLabel ? (
                  <span className="rounded bg-emerald-900/50 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                    {printPlacementLabel}
                  </span>
                ) : null}
              </div>
              <h2 className="truncate text-sm font-semibold text-white">{familyName}</h2>
              <p className="text-xs text-slate-400">
                {variants.length} of {poolForSelection.length} variant SKU(s) selected
                {fabricSummary ? ` · ${fabricSummary}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="step1-change-supplier-btn"
            onClick={() => setPickerOpen(true)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/60 hover:text-white"
          >
            Change Supplier Product
          </button>
        </section>
      ) : null}

      {/* Dual-Mode Supplier Picker */}
      {pickerOpen || !externalFamilyKey ? (
        <section
          ref={catalogSectionRef}
          className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">1. Choose a Supplier Product</h2>
              <p className="text-xs text-slate-400">
                Browse all active Gelato blanks or jump directly by product UID or manufacturer SKU.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Supplier selection mode"
                className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={pickerMode === 'browse'}
                  data-testid="step1-mode-browse"
                  onClick={() => {
                    setPickerMode('browse');
                    setIdGuidance(null);
                  }}
                  className={`rounded-md px-3 py-1.5 font-medium transition ${
                    pickerMode === 'browse'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Browse Catalog
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={pickerMode === 'by-id'}
                  data-testid="step1-mode-by-id"
                  onClick={() => setPickerMode('by-id')}
                  className={`rounded-md px-3 py-1.5 font-medium transition ${
                    pickerMode === 'by-id'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  By Supplier Product ID
                </button>
              </div>

              {externalFamilyKey ? (
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  Keep Current
                </button>
              ) : null}
            </div>
          </div>

          {pickerMode === 'by-id' ? (
            <div data-testid="step1-by-id-panel" className="space-y-4">
              <form onSubmit={(e) => void handleResolveIdSubmit(e)} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-400">
                      Catalog Hint (for Style SKU)
                      <select
                        aria-label="Supplier Catalog Hint"
                        value={activeCatalogUid}
                        onChange={(e) => setActiveCatalogUid(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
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
                    </label>
                  </div>

                  <div className="sm:col-span-9">
                    <label className="block text-[11px] font-medium text-slate-400">
                      Gelato Product UID or Manufacturer Style Code
                      <div className="mt-1 flex flex-wrap gap-2">
                        <input
                          type="text"
                          data-testid="supplier-product-id-input"
                          value={productIdInput}
                          onChange={(e) => {
                            setProductIdInput(e.target.value);
                            setIdGuidance(null);
                          }}
                          placeholder="e.g. apparel_product_gca_t-shirt_..._sttu200 or STTU200 / 5000B"
                          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                        />
                        <button
                          type="submit"
                          data-testid="resolve-product-id-btn"
                          disabled={resolvingProductId || !productIdInput.trim()}
                          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          {resolvingProductId ? 'Resolving...' : 'Resolve Product'}
                        </button>
                      </div>
                    </label>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400">
                  Pasting a single Gelato <code className="text-slate-200">productUid</code>{' '}
                  automatically loads its full sibling color &amp; size family (you can narrow to
                  the matched color below).
                </p>
              </form>

              {idGuidance ? (
                <div
                  data-testid="supplier-id-guidance"
                  className="rounded-lg border border-amber-700/60 bg-amber-950/30 px-4 py-3 text-xs text-amber-200"
                >
                  {idGuidance}
                </div>
              ) : null}

              {skuSearchResults && skuSearchResults.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-300">
                    Matching blanks for SKU in {activeCatalogUid}:
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {skuSearchResults.map(renderBlankCard)}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Category Quick Bar + Full Catalog Dropdown */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {categoryPills.map((pill) => {
                    const active = activeCatalogUid === pill.uid;
                    return (
                      <button
                        key={pill.uid}
                        type="button"
                        onClick={() => handleSelectCatalog(pill.uid)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          active
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-emerald-500/60 hover:text-white'
                        }`}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span>Catalog:</span>
                    <select
                      aria-label="Supplier Catalog"
                      value={activeCatalogUid}
                      onChange={(e) => handleSelectCatalog(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-white"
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
                  </label>
                </div>
              </div>

              {/* Row 1: Full-Catalog Search + Print Technique Toggle */}
              <div className="grid gap-3 md:grid-cols-12">
                <div className={hasGarmentPrintFacet ? 'md:col-span-8' : 'md:col-span-12'}>
                  <label className="block text-[11px] font-medium text-slate-400">
                    Search Blanks Across Full Catalog (or paste Gelato productUid)
                    <input
                      type="search"
                      data-testid="step1-catalog-search"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="e.g. Gildan 64000, Bella+Canvas 3001, organic, heavyweight..."
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                    />
                  </label>
                </div>

                {hasGarmentPrintFacet ? (
                  <div className="md:col-span-4">
                    <span className="block text-[11px] font-medium text-slate-400">
                      Print Technique
                    </span>
                    <div className="mt-1 grid grid-cols-3 rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
                      {(
                        [
                          { id: 'dtg', label: 'DTG Print' },
                          { id: 'embroidery', label: 'Embroidery' },
                          { id: 'all', label: 'All' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setPage(1);
                            setPrintTechnique(opt.id);
                          }}
                          className={`rounded-md px-2 py-1.5 font-medium transition ${
                            printTechnique === opt.id
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Smart Paste Shortcuts inside Browse Search */}
              {browseInputKind === 'GELATO_PRODUCT_UID' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-700/60 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
                  <span>Detected a Gelato productUid. Resolve it directly with all sibling sizes &amp; colors?</span>
                  <button
                    type="button"
                    disabled={resolvingProductId}
                    onClick={() => void resolveExactProductUid(searchText)}
                    className="rounded-md bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    {resolvingProductId ? 'Resolving...' : 'Resolve Product ID →'}
                  </button>
                </div>
              ) : browseInputKind === 'GELATO_TEMPLATE_UUID' || browseInputKind === 'GELATO_URL' ? (
                <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  {browseInputKind === 'GELATO_TEMPLATE_UUID'
                    ? 'That looks like a Gelato Store Template UUID. Cilqe sources from Gelato Catalog v3 — search by brand/model (e.g. 64000, 3001, STTU200) or paste a catalog productUid.'
                    : 'Gelato web URLs do not contain the catalog productUid. Search by brand or model code (e.g. 64000, 3001, STTU200).'}
                </div>
              ) : null}

              {/* Row 2: Facet Filters + Sort */}
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {availableFacetControls.map((facet) => (
                  <label key={facet.uid} className="block text-[11px] text-slate-400">
                    {facet.label}
                    <select
                      aria-label={facet.label}
                      value={attributeFilters[facet.uid]?.[0] ?? ''}
                      onChange={(e) => handleFacetChange(facet.uid, e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="">All {facet.label}</option>
                      {facet.values.map((val) => (
                        <option key={val.valueUid} value={val.valueUid}>
                          {val.title}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}

                <label className="block text-[11px] text-slate-400">
                  Sort By
                  <select
                    aria-label="Sort Blanks"
                    data-testid="step1-sort-select"
                    value={sortBy}
                    onChange={(e) => {
                      setPage(1);
                      setSortBy(e.target.value as CatalogSearchSortBy);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Active Filter Chips */}
              {activeFilterChips.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeFilterChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={chip.onClear}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[11px] text-slate-200 hover:border-slate-500"
                    >
                      <span>{chip.label}</span>
                      <span className="text-slate-400">&times;</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-2 py-0.5 text-[11px] text-emerald-400 hover:underline"
                  >
                    Clear all
                  </button>
                </div>
              ) : null}

              {/* Results Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span data-testid="step1-results-count">
                  {loadingCatalogs ? (
                    'Discovering active blanks...'
                  ) : families.length === 0 ? (
                    'Showing 0 blanks'
                  ) : (
                    <>
                      Showing{' '}
                      <strong className="text-slate-200">
                        {rangeStart}–{rangeEnd}
                      </strong>{' '}
                      of <strong className="text-slate-200">{totalFamilies ?? families.length}</strong>{' '}
                      blanks
                    </>
                  )}
                </span>

                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center gap-1">
                    <span>Per page:</span>
                    {([12, 24] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          if (pageSize !== sz) {
                            setPageSize(sz);
                            setPage(1);
                          }
                        }}
                        className={`rounded px-1.5 py-0.5 font-medium transition ${
                          pageSize === sz
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:text-white'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={loadingCatalogs}
                    onClick={() => setSearchRevision((r) => r + 1)}
                    className="text-slate-400 hover:text-slate-200 disabled:opacity-50"
                  >
                    Refresh
                  </button>
                </div>
              </div>

              {/* Compact Physical-Blank Grid */}
              {loadingCatalogs ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-32 animate-pulse rounded-xl border border-slate-800 bg-slate-950/60"
                    />
                  ))}
                </div>
              ) : families.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 p-6 text-center text-xs text-slate-400">
                  <p>No supplier blanks matched your active filters.</p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-2 rounded-md border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-white hover:border-emerald-500/60"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div
                  data-testid="wizard-supplier-grid"
                  className="grid gap-3 sm:grid-cols-2"
                >
                  {families.map(renderBlankCard)}
                </div>
              )}

              {/* Numbered Pagination Bar */}
              {!loadingCatalogs && (totalPages > 1 || hasMore || page > 1) ? (
                <nav
                  aria-label="Supplier catalog pagination"
                  data-testid="step1-pagination"
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3"
                >
                  <span data-testid="step1-page-summary" className="text-xs text-slate-400">
                    Page <strong className="text-slate-200">{page}</strong> of{' '}
                    <strong className="text-slate-200">{totalPages}</strong>
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="step1-page-prev"
                      disabled={page <= 1}
                      onClick={() => handlePageChange(page - 1)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-emerald-500/60 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      &larr; Previous
                    </button>

                    {paginationPages.map((entry, idx) =>
                      entry === 'ellipsis' ? (
                        <span key={`ellipsis-${idx}`} className="px-1.5 text-xs text-slate-500">
                          &hellip;
                        </span>
                      ) : (
                        <button
                          key={entry}
                          type="button"
                          data-testid={`step1-page-btn-${entry}`}
                          aria-current={entry === page ? 'page' : undefined}
                          onClick={() => handlePageChange(entry)}
                          className={`min-w-[28px] rounded-lg border px-2 py-1 text-xs font-medium transition ${
                            entry === page
                              ? 'border-emerald-500 bg-emerald-600 text-white'
                              : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600 hover:text-white'
                          }`}
                        >
                          {entry}
                        </button>
                      ),
                    )}

                    <button
                      type="button"
                      data-testid="step1-page-next"
                      disabled={page >= totalPages && !hasMore}
                      onClick={() => handlePageChange(page + 1)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-emerald-500/60 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next &rarr;
                    </button>
                  </div>
                </nav>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {/* Direct ID Resolution Banner + Scope Toggle */}
      {resolvedContext && externalFamilyKey ? (
        <div
          data-testid="resolved-product-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-700/60 bg-sky-950/25 px-4 py-3 text-xs text-sky-100"
        >
          <div className="space-y-0.5">
            <p className="font-medium">
              Resolved SKU{' '}
              <code className="rounded bg-slate-900 px-1.5 py-0.5 text-[11px] text-emerald-300">
                {resolvedContext.matchedProductUid}
              </code>{' '}
              ({resolvedContext.matchedColor} / {resolvedContext.matchedSize})
            </p>
            <p className="text-[11px] text-sky-200/80">
              {resolvedContext.fallbackSingleVariant
                ? 'Sibling catalog expansion was unavailable; loaded the matched SKU directly.'
                : `Auto-selected full sibling family (${resolvedContext.totalFamilyVariants} active SKUs).`}
            </p>
          </div>

          {!resolvedContext.fallbackSingleVariant && resolvedContext.totalFamilyVariants > 1 ? (
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
              <button
                type="button"
                data-testid="resolved-scope-all"
                onClick={() => handleResolvedScopeChange('all')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  resolvedContext.scope === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All Family Variants ({resolvedContext.totalFamilyVariants})
              </button>
              <button
                type="button"
                data-testid="resolved-scope-color"
                onClick={() => handleResolvedScopeChange('matched-color')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  resolvedContext.scope === 'matched-color'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Only {resolvedContext.matchedColor}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Variant & Print Placement Curation */}
      {externalFamilyKey ? (
        <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Curate Print Placement, Colors &amp; Sizes — {familyName}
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

          {/* Post-Selection Print Placement Picker */}
          {availablePrintConfigs.length > 1 ? (
            <div data-testid="step1-print-config-picker" className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  Print Placement ({availablePrintConfigs.length} supported by supplier)
                </span>
                {switchingPrintKey ? (
                  <span className="text-[11px] text-emerald-300">Switching placement...</span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {printConfigGroups.quickOptions.map((opt) => {
                  const isActive = opt.familyKey === externalFamilyKey;
                  return (
                    <button
                      key={opt.familyKey}
                      type="button"
                      disabled={Boolean(switchingPrintKey)}
                      onClick={() => void handleSwitchPrintConfig(opt)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        isActive
                          ? 'border-emerald-500 bg-emerald-600/30 text-emerald-200'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-emerald-500/60 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}

                {printConfigGroups.moreOptions.length > 0 ? (
                  <select
                    aria-label="More print placements"
                    data-testid="step1-more-placements-select"
                    disabled={Boolean(switchingPrintKey)}
                    value={
                      printConfigGroups.moreOptions.some((o) => o.familyKey === externalFamilyKey)
                        ? externalFamilyKey
                        : ''
                    }
                    onChange={(e) => {
                      const chosen = printConfigGroups.moreOptions.find(
                        (o) => o.familyKey === e.target.value,
                      );
                      if (chosen) void handleSwitchPrintConfig(chosen);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                      printConfigGroups.moreOptions.some((o) => o.familyKey === externalFamilyKey)
                        ? 'border-emerald-500 bg-emerald-950/50 text-emerald-200'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    <option value="">
                      More placements ({printConfigGroups.moreOptions.length})...
                    </option>
                    {printConfigGroups.moreDtgOptions.length > 0 ? (
                      <optgroup label="Multi-Zone DTG">
                        {printConfigGroups.moreDtgOptions.map((opt) => (
                          <option key={opt.familyKey} value={opt.familyKey}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                    {printConfigGroups.moreEmbroideryOptions.length > 0 ? (
                      <optgroup label="Embroidery">
                        {printConfigGroups.moreEmbroideryOptions.map((opt) => (
                          <option key={opt.familyKey} value={opt.familyKey}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                  </select>
                ) : null}
              </div>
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
                  Select All ({poolForSelection.length})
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

'use client';

import type {
  OfferVariantSnapshotDto,
  PaginatedProductBundlesResponseDto,
  PaginatedProductOffersResponseDto,
  ProductBundleDto,
  ProductOfferDto,
  Role,
} from '@cilqe/generated-types';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DataTable,
  type DataTableColumnConfig,
  type DataTableFacetConfig,
} from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { formatMoney } from '@/lib/merchandising-ui-helpers';
import { cn } from '@/lib/utils';

export interface OffersAndBundlesClientProps {
  readonly initialTab: 'offers' | 'bundles';
  readonly initialOffers: PaginatedProductOffersResponseDto;
  readonly initialBundles: PaginatedProductBundlesResponseDto;
  readonly userRoles: readonly Role[];
}

type StatusFilter = 'ALL' | 'DRAFT' | 'READY_FOR_REVIEW';

function formatVariantPriceRange(
  variants: readonly OfferVariantSnapshotDto[],
  currency: string,
): string {
  if (variants.length === 0) return 'No variants';
  const costs = variants.map((v) => v.unitCostCents);
  const min = Math.min(...costs);
  const max = Math.max(...costs);
  return min === max
    ? formatMoney(min, currency)
    : `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`;
}

function formatBundlePriceRange(bundle: ProductBundleDto): string {
  if (bundle.items.length === 0) return 'No items yet';
  let minSum = 0;
  let maxSum = 0;
  for (const item of bundle.items) {
    const costs = item.variants.map((v) => v.unitCostCents);
    minSum += Math.min(...costs) * item.quantity;
    maxSum += Math.max(...costs) * item.quantity;
  }
  return minSum === maxSum
    ? formatMoney(minSum, bundle.currency)
    : `${formatMoney(minSum, bundle.currency)} – ${formatMoney(maxSum, bundle.currency)}`;
}

function renderStatusBadge(status: string) {
  if (status === 'READY_FOR_REVIEW') {
    return (
      <Badge variant="success">
        <CheckCircle2 aria-hidden="true" />
        <span>READY_FOR_REVIEW</span>
      </Badge>
    );
  }
  return (
    <Badge variant="warning">
      <Clock aria-hidden="true" />
      <span>{status}</span>
    </Badge>
  );
}

function renderEligibilityBadge(eligibility: string, testId: string) {
  if (eligibility === 'BLOCKED') {
    return (
      <Badge variant="destructive" data-testid={testId}>
        <ShieldAlert aria-hidden="true" />
        <span>BLOCKED</span>
      </Badge>
    );
  }
  if (eligibility === 'SAMPLE_ONLY') {
    return (
      <Badge variant="warning" data-testid={testId}>
        <AlertTriangle aria-hidden="true" />
        <span>SAMPLE_ONLY</span>
      </Badge>
    );
  }
  return (
    <Badge variant="success" data-testid={testId}>
      <ShieldCheck aria-hidden="true" />
      <span>LIVE_READY</span>
    </Badge>
  );
}

export function OffersAndBundlesClient({
  initialTab,
  initialOffers,
  initialBundles,
  userRoles,
}: OffersAndBundlesClientProps) {
  const canOperate = userRoles.includes('operator') || userRoles.includes('admin');

  const [activeTab, setActiveTab] = useState<'offers' | 'bundles'>(initialTab);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [offers, setOffers] = useState<ProductOfferDto[]>(initialOffers.items);
  const [offersTotal, setOffersTotal] = useState(initialOffers.total);
  const [bundles, setBundles] = useState<ProductBundleDto[]>(initialBundles.items);
  const [bundlesTotal, setBundlesTotal] = useState(initialBundles.total);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [eligibilityFilters, setEligibilityFilters] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const statusCounts = useMemo(() => {
    const source = activeTab === 'offers' ? offers : bundles;
    return {
      ALL: source.length,
      DRAFT: source.filter((item) => item.status === 'DRAFT').length,
      READY_FOR_REVIEW: source.filter((item) => item.status === 'READY_FOR_REVIEW').length,
    };
  }, [activeTab, offers, bundles]);

  const visibleOffers = useMemo(
    () =>
      offers.filter((offer) => {
        if (statusFilter !== 'ALL' && offer.status !== statusFilter) return false;
        const elig = offer.publishingEligibility ?? 'LIVE_READY';
        if (eligibilityFilters.length > 0 && !eligibilityFilters.includes(elig)) return false;
        return true;
      }),
    [offers, statusFilter, eligibilityFilters],
  );

  const visibleBundles = useMemo(
    () =>
      bundles.filter((bundle) => {
        if (statusFilter !== 'ALL' && bundle.status !== statusFilter) return false;
        const elig = bundle.publishingEligibility ?? 'LIVE_READY';
        if (eligibilityFilters.length > 0 && !eligibilityFilters.includes(elig)) return false;
        return true;
      }),
    [bundles, statusFilter, eligibilityFilters],
  );

  async function reloadLists(nextSearch = search) {
    const params = new URLSearchParams({ limit: '50', offset: '0' });
    if (nextSearch.trim()) params.set('search', nextSearch.trim());
    const [offersRes, bundlesRes] = await Promise.all([
      fetch(`/api/merchandising/offers?${params.toString()}`, { cache: 'no-store' }),
      fetch(`/api/merchandising/bundles?${params.toString()}`, { cache: 'no-store' }),
    ]);
    if (offersRes.ok) {
      const data = (await offersRes.json()) as PaginatedProductOffersResponseDto;
      setOffers(data.items);
      setOffersTotal(data.total);
    }
    if (bundlesRes.ok) {
      const data = (await bundlesRes.json()) as PaginatedProductBundlesResponseDto;
      setBundles(data.items);
      setBundlesTotal(data.total);
    }
  }

  async function handleRefreshOfferPrices(offer: ProductOfferDto) {
    setBusyId(offer.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}/refresh-live`,
        { method: 'POST' },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        setError(body.message ?? 'Failed to refresh offer prices.');
        return;
      }
      const data = (await res.json()) as {
        offer: ProductOfferDto;
        refreshedCount: number;
      };
      setOffers((prev) => prev.map((o) => (o.id === offer.id ? data.offer : o)));
      setFeedback(`Refreshed ${data.refreshedCount} variant price(s) for "${data.offer.title}".`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkRefreshOffers(selected: ProductOfferDto[], clearSelection: () => void) {
    setBulkBusy(true);
    setError(null);
    setFeedback(null);
    let refreshedOffers = 0;
    let totalVariants = 0;
    try {
      for (const offer of selected) {
        const res = await fetch(
          `/api/merchandising/offers/${encodeURIComponent(offer.id)}/refresh-live`,
          { method: 'POST' },
        );
        if (res.ok) {
          const data = (await res.json()) as { offer: ProductOfferDto; refreshedCount: number };
          setOffers((prev) => prev.map((o) => (o.id === offer.id ? data.offer : o)));
          refreshedOffers += 1;
          totalVariants += data.refreshedCount;
        }
      }
      const msg = `Refreshed ${totalVariants} variant price(s) across ${refreshedOffers} offer(s).`;
      setFeedback(msg);
      toast.success(msg);
      clearSelection();
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleDeleteOffer(offer: ProductOfferDto) {
    setBusyId(offer.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/merchandising/offers/${encodeURIComponent(offer.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setError('Failed to delete offer.');
        return;
      }
      setOffers((prev) => prev.filter((o) => o.id !== offer.id));
      setOffersTotal((t) => Math.max(0, t - 1));
      setFeedback(`Deleted offer "${offer.title}".`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRefreshBundlePrices(bundle: ProductBundleDto) {
    setBusyId(bundle.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/refresh-live`,
        { method: 'POST' },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        setError(body.message ?? 'Failed to refresh bundle prices.');
        return;
      }
      const data = (await res.json()) as {
        bundle: ProductBundleDto;
        refreshedCount: number;
      };
      setBundles((prev) => prev.map((b) => (b.id === bundle.id ? data.bundle : b)));
      setFeedback(
        `Refreshed ${data.refreshedCount} variant price(s) for bundle "${data.bundle.title}".`,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkRefreshBundles(
    selected: ProductBundleDto[],
    clearSelection: () => void,
  ) {
    setBulkBusy(true);
    setError(null);
    setFeedback(null);
    let refreshedBundles = 0;
    let totalVariants = 0;
    try {
      for (const bundle of selected) {
        if (bundle.items.length === 0) continue;
        const res = await fetch(
          `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/refresh-live`,
          { method: 'POST' },
        );
        if (res.ok) {
          const data = (await res.json()) as { bundle: ProductBundleDto; refreshedCount: number };
          setBundles((prev) => prev.map((b) => (b.id === bundle.id ? data.bundle : b)));
          refreshedBundles += 1;
          totalVariants += data.refreshedCount;
        }
      }
      const msg = `Refreshed ${totalVariants} variant price(s) across ${refreshedBundles} bundle(s).`;
      setFeedback(msg);
      toast.success(msg);
      clearSelection();
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleDeleteBundle(bundle: ProductBundleDto) {
    setBusyId(bundle.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/merchandising/bundles/${encodeURIComponent(bundle.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setError('Failed to delete bundle.');
        return;
      }
      setBundles((prev) => prev.filter((b) => b.id !== bundle.id));
      setBundlesTotal((t) => Math.max(0, t - 1));
      setFeedback(`Deleted bundle "${bundle.title}".`);
    } finally {
      setBusyId(null);
    }
  }

  const facets: DataTableFacetConfig[] = [
    {
      id: 'eligibility',
      title: 'Eligibility',
      options: [
        { value: 'LIVE_READY', label: 'Live Ready' },
        { value: 'SAMPLE_ONLY', label: 'Sample Only' },
        { value: 'BLOCKED', label: 'Blocked' },
      ],
      selected: eligibilityFilters,
      onChange: setEligibilityFilters,
    },
  ];

  const offerColumns = useMemo<DataTableColumnConfig<ProductOfferDto>[]>(
    () => [
      {
        id: 'title',
        label: 'Offer',
        accessorFn: (o) => o.title,
        enableHiding: false,
        cell: (offer) => {
          const primaryMockupId = offer.creativeBinding?.primaryMockupAssetId ?? null;
          return (
            <div className="flex min-w-52 items-center gap-3">
              <Link
                href={`/offers/${offer.id}`}
                data-canvas="light"
                className="cilqe-mockup-canvas flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border"
              >
                {primaryMockupId ? (
                  <img
                    src={`/api/creative/mockups/${encodeURIComponent(primaryMockupId)}/image`}
                    alt={offer.title}
                    className="size-full object-contain"
                  />
                ) : (
                  <span className="px-1 text-center text-[9px] font-medium text-slate-700">
                    No Img
                  </span>
                )}
              </Link>
              <div className="min-w-0">
                <Link
                  href={`/offers/${offer.id}`}
                  className="block truncate font-semibold text-foreground hover:text-primary hover:underline"
                >
                  {offer.title}
                </Link>
                <p className="truncate text-[11px] text-muted-foreground">
                  {offer.familyName}
                  {offer.printPlacementLabel ? ` · ${offer.printPlacementLabel}` : ''}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        id: 'market',
        label: 'Market',
        accessorFn: (o) => `${o.country}/${o.currency}`,
        cell: (offer) => (
          <Badge variant="outline" className="font-mono text-[10px]">
            {offer.country} / {offer.currency}
          </Badge>
        ),
      },
      {
        id: 'status',
        label: 'Status',
        accessorFn: (o) => o.status,
        cell: (offer) => renderStatusBadge(offer.status),
      },
      {
        id: 'eligibility',
        label: 'Eligibility',
        accessorFn: (o) => o.publishingEligibility ?? 'LIVE_READY',
        cell: (offer) =>
          renderEligibilityBadge(
            offer.publishingEligibility ?? 'LIVE_READY',
            'offer-card-eligibility-badge',
          ),
      },
      {
        id: 'variants',
        label: 'Variants',
        accessorFn: (o) => o.variants.length,
        cell: (offer) => (
          <span className="font-mono text-xs text-foreground">{offer.variants.length}</span>
        ),
      },
      {
        id: 'commercials',
        label: 'Commercials',
        accessorFn: (o) => o.marginSummary?.minMarginBps ?? -1,
        cell: (offer) => {
          if (offer.marginSummary && offer.marginSummary.variants.length > 0) {
            const prices = offer.marginSummary.variants.map((v) => v.retailPriceCents);
            const min = Math.min(...prices);
            const max = Math.max(...prices);
            const retailRange =
              min === max
                ? formatMoney(min, offer.currency)
                : `${formatMoney(min, offer.currency)} – ${formatMoney(max, offer.currency)}`;
            return (
              <div className="space-y-1">
                <p className="font-mono text-xs font-semibold text-foreground">{retailRange}</p>
                <Badge
                  variant={offer.marginSummary.allVariantsMeetFloor ? 'success' : 'destructive'}
                >
                  {(offer.marginSummary.minMarginBps / 100).toFixed(1)}% min margin
                </Badge>
              </div>
            );
          }
          return (
            <div className="text-[11px] text-muted-foreground">
              <p className="font-mono font-semibold text-foreground">
                {formatVariantPriceRange(offer.variants, offer.currency)}
              </p>
              <p>base cost</p>
            </div>
          );
        },
      },
      {
        id: 'actions',
        label: 'Actions',
        enableSorting: false,
        enableHiding: false,
        cell: (offer) => {
          const isBusy = busyId === offer.id;
          return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {canOperate ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => void handleRefreshOfferPrices(offer)}
                  >
                    <RefreshCw className="size-3" aria-hidden="true" />
                    Refresh Prices
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => void handleDeleteOffer(offer)}
                    className="border-destructive/45 text-foreground hover:bg-destructive/15"
                  >
                    <Trash2 className="size-3 text-destructive" aria-hidden="true" />
                    Delete
                  </Button>
                </>
              ) : null}
              <Button asChild size="sm">
                <Link href={`/offers/${offer.id}`}>Manage &rarr;</Link>
              </Button>
            </div>
          );
        },
      },
    ],
    [busyId, canOperate],
  );

  const bundleColumns = useMemo<DataTableColumnConfig<ProductBundleDto>[]>(
    () => [
      {
        id: 'title',
        label: 'Bundle',
        accessorFn: (b) => b.title,
        enableHiding: false,
        cell: (bundle) => {
          const boundPrimaryIds = bundle.items
            .map((item) => item.creativeBinding?.primaryMockupAssetId ?? null)
            .filter((id): id is string => Boolean(id))
            .slice(0, 3);
          return (
            <div className="flex min-w-52 items-center gap-3">
              <Link
                href={`/bundles/${bundle.id}`}
                data-canvas="light"
                className="cilqe-mockup-canvas flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border p-0.5"
              >
                {boundPrimaryIds.length > 0 ? (
                  <div
                    className={cn(
                      'grid size-full gap-0.5',
                      boundPrimaryIds.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
                    )}
                  >
                    {boundPrimaryIds.map((mockupId) => (
                      <img
                        key={mockupId}
                        src={`/api/creative/mockups/${encodeURIComponent(mockupId)}/image`}
                        alt={bundle.title}
                        className="size-full rounded-sm object-contain"
                      />
                    ))}
                  </div>
                ) : (
                  <span className="px-1 text-center text-[9px] font-medium text-slate-700">
                    No Img
                  </span>
                )}
              </Link>
              <Link
                href={`/bundles/${bundle.id}`}
                className="truncate font-semibold text-foreground hover:text-primary hover:underline"
              >
                {bundle.title}
              </Link>
            </div>
          );
        },
      },
      {
        id: 'market',
        label: 'Market Lock',
        accessorFn: (b) => `${b.country}/${b.currency}`,
        cell: (bundle) => (
          <Badge variant="outline" className="font-mono text-[10px]">
            {bundle.country} / {bundle.currency}
          </Badge>
        ),
      },
      {
        id: 'status',
        label: 'Status',
        accessorFn: (b) => b.status,
        cell: (bundle) => renderStatusBadge(bundle.status),
      },
      {
        id: 'eligibility',
        label: 'Eligibility',
        accessorFn: (b) => b.publishingEligibility ?? 'LIVE_READY',
        cell: (bundle) =>
          renderEligibilityBadge(
            bundle.publishingEligibility ?? 'LIVE_READY',
            'bundle-card-eligibility-badge',
          ),
      },
      {
        id: 'items',
        label: 'Items',
        accessorFn: (b) => b.items.length,
        cell: (bundle) => (
          <span className="font-mono text-xs text-foreground">{bundle.items.length}</span>
        ),
      },
      {
        id: 'commercials',
        label: 'Commercials',
        accessorFn: (b) => b.marginSummary?.worstCaseGrossMarginBps ?? -1,
        cell: (bundle) => {
          if (bundle.marginSummary) {
            return (
              <div className="space-y-1">
                <p className="font-mono text-xs font-semibold text-foreground">
                  {formatMoney(bundle.marginSummary.bundleRetailPriceCents, bundle.currency)}
                </p>
                <Badge variant={bundle.marginSummary.meetsFloor ? 'success' : 'destructive'}>
                  {(bundle.marginSummary.worstCaseGrossMarginBps / 100).toFixed(1)}% worst-case
                </Badge>
              </div>
            );
          }
          return (
            <div className="text-[11px] text-muted-foreground">
              <p className="font-mono font-semibold text-foreground">
                {formatBundlePriceRange(bundle)}
              </p>
              <p>combined base cost</p>
            </div>
          );
        },
      },
      {
        id: 'actions',
        label: 'Actions',
        enableSorting: false,
        enableHiding: false,
        cell: (bundle) => {
          const isBusy = busyId === bundle.id;
          return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {canOperate ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy || bundle.items.length === 0}
                    onClick={() => void handleRefreshBundlePrices(bundle)}
                  >
                    <RefreshCw className="size-3" aria-hidden="true" />
                    Refresh Prices
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => void handleDeleteBundle(bundle)}
                    className="border-destructive/45 text-foreground hover:bg-destructive/15"
                  >
                    <Trash2 className="size-3 text-destructive" aria-hidden="true" />
                    Delete
                  </Button>
                </>
              ) : null}
              <Button asChild size="sm">
                <Link href={`/bundles/${bundle.id}`}>Manage Bundle &rarr;</Link>
              </Button>
            </div>
          );
        },
      },
    ],
    [busyId, canOperate],
  );

  const viewSwitcher = (
    <div
      role="group"
      aria-label="Offers and bundles view mode"
      className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5"
    >
      <Button
        type="button"
        variant={viewMode === 'table' ? 'default' : 'ghost'}
        size="sm"
        data-testid="offers-view-table"
        aria-pressed={viewMode === 'table'}
        onClick={() => setViewMode('table')}
        className="h-7 gap-1 px-2"
      >
        <List className="size-3.5" aria-hidden="true" />
        <span>Table</span>
      </Button>
      <Button
        type="button"
        variant={viewMode === 'cards' ? 'default' : 'ghost'}
        size="sm"
        data-testid="offers-view-cards"
        aria-pressed={viewMode === 'cards'}
        onClick={() => setViewMode('cards')}
        className="h-7 gap-1 px-2"
      >
        <LayoutGrid className="size-3.5" aria-hidden="true" />
        <span>Cards</span>
      </Button>
    </div>
  );

  const searchInput = (
    <div className="relative w-full sm:w-64">
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        aria-label="Search offers and bundles"
        value={search}
        onChange={(e) => {
          const val = e.target.value;
          setSearch(val);
          void reloadLists(val);
        }}
        placeholder="Search by title..."
        className="pl-8"
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Offers and Bundles views">
          <Button
            type="button"
            role="tab"
            variant={activeTab === 'offers' ? 'default' : 'outline'}
            aria-selected={activeTab === 'offers'}
            onClick={() => setActiveTab('offers')}
            className="h-9 px-4"
          >
            Single Product Offers ({offersTotal})
          </Button>
          <Button
            type="button"
            role="tab"
            variant={activeTab === 'bundles' ? 'default' : 'outline'}
            aria-selected={activeTab === 'bundles'}
            onClick={() => setActiveTab('bundles')}
            className="h-9 px-4"
          >
            Product Bundles ({bundlesTotal})
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm">
            <Link href="/product-templates">+ Create from Template</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/raw-products">+ Browse Raw Products</Link>
          </Button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'ALL', label: `All (${statusCounts.ALL})` },
            { id: 'DRAFT', label: `Draft (${statusCounts.DRAFT})` },
            { id: 'READY_FOR_REVIEW', label: `Ready for Review (${statusCounts.READY_FOR_REVIEW})` },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            aria-pressed={statusFilter === pill.id}
            onClick={() => setStatusFilter(pill.id)}
            className={cn(
              'min-h-7 rounded-full border px-3 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
              statusFilter === pill.id
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-destructive/45 bg-destructive/10 px-4 py-2.5 text-xs text-foreground"
        >
          <XCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-success/45 bg-success/10 px-4 py-2.5 text-xs text-foreground"
        >
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      ) : null}

      {activeTab === 'offers' ? (
        viewMode === 'table' ? (
          <DataTable
            data={visibleOffers}
            columns={offerColumns}
            getRowId={(o) => o.id}
            enableRowSelection={canOperate}
            renderBulkActions={(selected, clearSelection) => (
              <Button
                type="button"
                size="sm"
                disabled={bulkBusy}
                onClick={() => void handleBulkRefreshOffers(selected, clearSelection)}
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                {bulkBusy ? 'Refreshing...' : 'Refresh Selected Prices'}
              </Button>
            )}
            facets={facets}
            toolbarLeft={searchInput}
            toolbarRight={viewSwitcher}
            containerTestId="offers-list"
            rowTestId="offer-card"
            emptyState={
              <div className="space-y-2 py-4">
                <p className="text-sm text-foreground">
                  {offers.length === 0
                    ? 'No Single Product Offers saved yet.'
                    : 'No offers matched the active status filter.'}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button asChild size="sm">
                    <Link href="/product-templates">+ Create from Template</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/raw-products">Browse Raw Products</Link>
                  </Button>
                </div>
              </div>
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {searchInput}
              {viewSwitcher}
            </div>
            {visibleOffers.length === 0 ? (
              <Card className="border-dashed p-8 text-center">
                <p className="text-sm text-muted-foreground">
                  {offers.length === 0
                    ? 'No Single Product Offers saved yet.'
                    : 'No offers matched the active status filter.'}
                </p>
              </Card>
            ) : (
              <div data-testid="offers-list" className="grid gap-4 md:grid-cols-2">
                {visibleOffers.map((offer) => {
                  const detailUrl = `/raw-products/${encodeURIComponent(offer.provider)}/${encodeURIComponent(offer.catalogUid)}/${encodeURIComponent(offer.externalFamilyKey)}?country=${encodeURIComponent(offer.country)}&currency=${encodeURIComponent(offer.currency)}`;
                  const isBusy = busyId === offer.id;
                  const primaryMockupId = offer.creativeBinding?.primaryMockupAssetId ?? null;
                  const eligibility = offer.publishingEligibility ?? 'LIVE_READY';
                  const warnings = offer.unverifiedPrintSpecWarnings ?? [];
                  const retailRange = (() => {
                    if (!offer.marginSummary || offer.marginSummary.variants.length === 0) {
                      return null;
                    }
                    const prices = offer.marginSummary.variants.map((v) => v.retailPriceCents);
                    const min = Math.min(...prices);
                    const max = Math.max(...prices);
                    return min === max
                      ? formatMoney(min, offer.currency)
                      : `${formatMoney(min, offer.currency)} – ${formatMoney(max, offer.currency)}`;
                  })();

                  return (
                    <Card key={offer.id} data-testid="offer-card" className="flex flex-col justify-between">
                      <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                        <div className="flex gap-4">
                          <Link
                            href={`/offers/${offer.id}`}
                            data-canvas="light"
                            className="cilqe-mockup-canvas flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border"
                          >
                            {primaryMockupId ? (
                              <img
                                src={`/api/creative/mockups/${encodeURIComponent(primaryMockupId)}/image`}
                                alt={offer.title}
                                className="size-full object-contain"
                              />
                            ) : (
                              <span className="px-1.5 text-center text-[10px] font-medium text-slate-700">
                                No Mockup
                              </span>
                            )}
                          </Link>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                                  {offer.brand ?? offer.catalogUid} &bull; {offer.country} /{' '}
                                  {offer.currency}
                                </span>
                                <Link href={`/offers/${offer.id}`}>
                                  <h2 className="mt-0.5 truncate text-lg font-semibold text-foreground hover:text-primary">
                                    {offer.title}
                                  </h2>
                                </Link>
                                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                  {offer.familyName}
                                  {offer.printPlacementLabel
                                    ? ` · ${offer.printPlacementLabel}`
                                    : ''}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {renderStatusBadge(offer.status)}
                                {renderEligibilityBadge(eligibility, 'offer-card-eligibility-badge')}
                                <Badge variant="outline">{offer.variants.length} variants</Badge>
                              </div>
                            </div>

                            {warnings.length > 0 ? (
                              <p
                                className={cn(
                                  'mt-2 truncate rounded border px-2 py-1 text-[11px] text-foreground',
                                  eligibility === 'BLOCKED'
                                    ? 'border-destructive/45 bg-destructive/10'
                                    : 'border-warning/45 bg-warning/10',
                                )}
                                title={warnings.join(' · ')}
                              >
                                {warnings.length} print-spec advisory: {warnings[0]}
                              </p>
                            ) : null}

                            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                              {retailRange && offer.marginSummary ? (
                                <>
                                  <span className="font-semibold text-foreground">
                                    Retail: {retailRange}
                                  </span>
                                  <Badge
                                    variant={
                                      offer.marginSummary.allVariantsMeetFloor
                                        ? 'success'
                                        : 'destructive'
                                    }
                                  >
                                    {(offer.marginSummary.minMarginBps / 100).toFixed(1)}% min
                                    margin
                                  </Badge>
                                </>
                              ) : (
                                <span className="font-semibold text-foreground">
                                  {formatVariantPriceRange(offer.variants, offer.currency)}{' '}
                                  <span className="font-normal text-muted-foreground">
                                    base unit cost (excl. shipping)
                                  </span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                          <Link
                            href={detailUrl}
                            className="text-xs text-muted-foreground underline hover:text-primary"
                          >
                            Configure another variant set
                          </Link>

                          <div className="flex items-center gap-2">
                            {canOperate ? (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => void handleRefreshOfferPrices(offer)}
                                >
                                  Refresh Prices
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteOffer(offer)}
                                  className="border-destructive/45 text-foreground hover:bg-destructive/15"
                                >
                                  Delete
                                </Button>
                              </>
                            ) : null}
                            <Button asChild size="sm">
                              <Link href={`/offers/${offer.id}`}>Manage &rarr;</Link>
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )
      ) : viewMode === 'table' ? (
        <DataTable
          data={visibleBundles}
          columns={bundleColumns}
          getRowId={(b) => b.id}
          enableRowSelection={canOperate}
          renderBulkActions={(selected, clearSelection) => (
            <Button
              type="button"
              size="sm"
              disabled={bulkBusy}
              onClick={() => void handleBulkRefreshBundles(selected, clearSelection)}
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              {bulkBusy ? 'Refreshing...' : 'Refresh Selected Prices'}
            </Button>
          )}
          facets={facets}
          toolbarLeft={searchInput}
          toolbarRight={viewSwitcher}
          containerTestId="bundles-list"
          rowTestId="bundle-card"
          emptyState={
            <div className="space-y-2 py-4">
              <p className="text-sm text-foreground">
                {bundles.length === 0
                  ? 'No Product Bundles created yet.'
                  : 'No bundles matched the active status filter.'}
              </p>
              <Button asChild size="sm">
                <Link href="/raw-products">Browse Raw Products</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {searchInput}
            {viewSwitcher}
          </div>
          {visibleBundles.length === 0 ? (
            <Card className="border-dashed p-8 text-center">
              <p className="text-sm text-muted-foreground">
                {bundles.length === 0
                  ? 'No Product Bundles created yet.'
                  : 'No bundles matched the active status filter.'}
              </p>
            </Card>
          ) : (
            <div data-testid="bundles-list" className="grid gap-4 md:grid-cols-2">
              {visibleBundles.map((bundle) => {
                const isBusy = busyId === bundle.id;
                const eligibility = bundle.publishingEligibility ?? 'LIVE_READY';
                const warnings = bundle.unverifiedPrintSpecWarnings ?? [];
                const boundPrimaryIds = bundle.items
                  .map((item) => item.creativeBinding?.primaryMockupAssetId ?? null)
                  .filter((id): id is string => Boolean(id))
                  .slice(0, 3);

                return (
                  <Card key={bundle.id} data-testid="bundle-card">
                    <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                      <div className="flex gap-4">
                        <Link
                          href={`/bundles/${bundle.id}`}
                          data-canvas="light"
                          className="cilqe-mockup-canvas flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border p-1"
                        >
                          {boundPrimaryIds.length > 0 ? (
                            <div
                              className={cn(
                                'grid size-full gap-0.5',
                                boundPrimaryIds.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
                              )}
                            >
                              {boundPrimaryIds.map((mockupId) => (
                                <img
                                  key={mockupId}
                                  src={`/api/creative/mockups/${encodeURIComponent(mockupId)}/image`}
                                  alt={bundle.title}
                                  className="size-full rounded-sm object-contain"
                                />
                              ))}
                            </div>
                          ) : (
                            <span className="px-1.5 text-center text-[10px] font-medium text-slate-700">
                              No Mockups
                            </span>
                          )}
                        </Link>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                                Market Lock: {bundle.country} / {bundle.currency}
                              </span>
                              <Link href={`/bundles/${bundle.id}`}>
                                <h2 className="mt-0.5 truncate text-lg font-semibold text-foreground hover:text-primary">
                                  {bundle.title}
                                </h2>
                              </Link>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {renderStatusBadge(bundle.status)}
                              {renderEligibilityBadge(eligibility, 'bundle-card-eligibility-badge')}
                              <Badge variant="outline">{bundle.items.length} item(s)</Badge>
                            </div>
                          </div>

                          {warnings.length > 0 ? (
                            <p
                              className={cn(
                                'mt-2 truncate rounded border px-2 py-1 text-[11px] text-foreground',
                                eligibility === 'BLOCKED'
                                  ? 'border-destructive/45 bg-destructive/10'
                                  : 'border-warning/45 bg-warning/10',
                              )}
                              title={warnings.join(' · ')}
                            >
                              {warnings.length} print-spec advisory: {warnings[0]}
                            </p>
                          ) : null}

                          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                            {bundle.marginSummary ? (
                              <>
                                <span className="font-semibold text-foreground">
                                  Retail:{' '}
                                  {formatMoney(
                                    bundle.marginSummary.bundleRetailPriceCents,
                                    bundle.currency,
                                  )}
                                </span>
                                <Badge
                                  variant={bundle.marginSummary.meetsFloor ? 'success' : 'destructive'}
                                >
                                  {(bundle.marginSummary.worstCaseGrossMarginBps / 100).toFixed(1)}%
                                  worst-case
                                </Badge>
                              </>
                            ) : (
                              <span className="font-semibold text-foreground">
                                {formatBundlePriceRange(bundle)}{' '}
                                <span className="font-normal text-muted-foreground">
                                  combined base cost (excl. shipping)
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                        {canOperate ? (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy || bundle.items.length === 0}
                              onClick={() => void handleRefreshBundlePrices(bundle)}
                            >
                              Refresh Prices
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleDeleteBundle(bundle)}
                              className="border-destructive/45 text-foreground hover:bg-destructive/15"
                            >
                              Delete
                            </Button>
                          </>
                        ) : null}
                        <Button asChild size="sm">
                          <Link href={`/bundles/${bundle.id}`}>Manage Bundle &rarr;</Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

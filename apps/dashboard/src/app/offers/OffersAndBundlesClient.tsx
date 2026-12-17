'use client';

import type {
  OfferVariantSnapshotDto,
  PaginatedProductBundlesResponseDto,
  PaginatedProductOffersResponseDto,
  ProductBundleDto,
  ProductOfferDto,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { formatMoney } from '@/lib/merchandising-ui-helpers';
import { formatPublishingEligibilityBadge } from '@/lib/print-spec-ui-helpers';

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

export function OffersAndBundlesClient({
  initialTab,
  initialOffers,
  initialBundles,
  userRoles,
}: OffersAndBundlesClientProps) {
  const canOperate =
    userRoles.includes('operator') || userRoles.includes('admin');

  const [activeTab, setActiveTab] = useState<'offers' | 'bundles'>(initialTab);
  const [offers, setOffers] = useState<ProductOfferDto[]>(initialOffers.items);
  const [offersTotal, setOffersTotal] = useState(initialOffers.total);
  const [bundles, setBundles] = useState<ProductBundleDto[]>(initialBundles.items);
  const [bundlesTotal, setBundlesTotal] = useState(initialBundles.total);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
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
      statusFilter === 'ALL'
        ? offers
        : offers.filter((offer) => offer.status === statusFilter),
    [offers, statusFilter],
  );

  const visibleBundles = useMemo(
    () =>
      statusFilter === 'ALL'
        ? bundles
        : bundles.filter((bundle) => bundle.status === statusFilter),
    [bundles, statusFilter],
  );

  async function reloadLists(nextSearch = search) {
    const params = new URLSearchParams({ limit: '50', offset: '0' });
    if (nextSearch.trim()) params.set('search', nextSearch.trim());
    const [offersRes, bundlesRes] = await Promise.all([
      fetch(`/api/merchandising/offers?${params.toString()}`, {
        cache: 'no-store',
      }),
      fetch(`/api/merchandising/bundles?${params.toString()}`, {
        cache: 'no-store',
      }),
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
      setOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? data.offer : o)),
      );
      setFeedback(
        `Refreshed ${data.refreshedCount} variant price(s) for "${data.offer.title}".`,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteOffer(offer: ProductOfferDto) {
    setBusyId(offer.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}`,
        { method: 'DELETE' },
      );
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
      setBundles((prev) =>
        prev.map((b) => (b.id === bundle.id ? data.bundle : b)),
      );
      setFeedback(
        `Refreshed ${data.refreshedCount} variant price(s) for bundle "${data.bundle.title}".`,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteBundle(bundle: ProductBundleDto) {
    setBusyId(bundle.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}`,
        { method: 'DELETE' },
      );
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
        <div className="flex gap-2" role="tablist" aria-label="Offers and Bundles views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'offers'}
            onClick={() => setActiveTab('offers')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'offers'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Single Product Offers ({offersTotal})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bundles'}
            onClick={() => setActiveTab('bundles')}
            className={`rounded-md px-4 py-2 text-sm font-medium transition ${
              activeTab === 'bundles'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Product Bundles ({bundlesTotal})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Search offers and bundles"
            value={search}
            onChange={(e) => {
              const val = e.target.value;
              setSearch(val);
              void reloadLists(val);
            }}
            placeholder="Search by title..."
            className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white placeholder-slate-500"
          />
          <Link
            href="/product-templates"
            className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            + Create from Template
          </Link>
          <Link
            href="/raw-products"
            className="rounded-md border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/60"
          >
            + Browse Raw Products
          </Link>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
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
            onClick={() => setStatusFilter(pill.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              statusFilter === pill.id
                ? 'bg-slate-200 text-slate-950'
                : 'border border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/40 px-4 py-2.5 text-sm text-rose-200"
        >
          {error}
        </div>
      ) : null}

      {feedback ? (
        <div className="rounded-lg border border-emerald-700 bg-emerald-950/40 px-4 py-2.5 text-sm text-emerald-200">
          {feedback}
        </div>
      ) : null}

      {activeTab === 'offers' ? (
        visibleOffers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
            <p className="text-sm text-slate-300">
              {offers.length === 0
                ? 'No Single Product Offers saved yet.'
                : 'No offers matched the active status filter.'}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Link
                href="/product-templates"
                className="inline-block rounded bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                + Create from Template
              </Link>
              <Link
                href="/raw-products"
                className="inline-block rounded border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/60"
              >
                Browse Raw Products
              </Link>
            </div>
          </div>
        ) : (
          <div data-testid="offers-list" className="grid gap-4 md:grid-cols-2">
            {visibleOffers.map((offer) => {
              const detailUrl = `/raw-products/${encodeURIComponent(offer.provider)}/${encodeURIComponent(offer.catalogUid)}/${encodeURIComponent(offer.externalFamilyKey)}?country=${encodeURIComponent(offer.country)}&currency=${encodeURIComponent(offer.currency)}`;
              const isBusy = busyId === offer.id;
              const primaryMockupId = offer.creativeBinding?.primaryMockupAssetId ?? null;
              const eligibility = offer.publishingEligibility ?? 'LIVE_READY';
              const eligibilityBadge = formatPublishingEligibilityBadge(eligibility);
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
                <article
                  key={offer.id}
                  data-testid="offer-card"
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-5"
                >
                  <div className="flex gap-4">
                    <Link
                      href={`/offers/${offer.id}`}
                      className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-100"
                    >
                      {primaryMockupId ? (
                        <img
                          src={`/api/creative/mockups/${encodeURIComponent(primaryMockupId)}/image`}
                          alt={offer.title}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="px-1.5 text-center text-[10px] font-medium text-slate-500">
                          No Mockup
                        </span>
                      )}
                    </Link>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                            {offer.brand ?? offer.catalogUid} &bull; {offer.country} /{' '}
                            {offer.currency}
                          </span>
                          <Link href={`/offers/${offer.id}`}>
                            <h2 className="mt-0.5 truncate text-lg font-semibold text-white hover:text-emerald-300">
                              {offer.title}
                            </h2>
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {offer.familyName}
                            {offer.printPlacementLabel
                              ? ` · ${offer.printPlacementLabel}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              offer.status === 'READY_FOR_REVIEW'
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            {offer.status}
                          </span>
                          <span
                            data-testid="offer-card-eligibility-badge"
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${eligibilityBadge.className}`}
                          >
                            {eligibilityBadge.label}
                          </span>
                          <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] text-slate-300">
                            {offer.variants.length} variants
                          </span>
                        </div>
                      </div>

                      {warnings.length > 0 ? (
                        <p
                          className={`mt-2 truncate rounded border px-2 py-1 text-[11px] ${
                            eligibility === 'BLOCKED'
                              ? 'border-rose-700/50 bg-rose-950/30 text-rose-200'
                              : 'border-amber-700/50 bg-amber-950/30 text-amber-200'
                          }`}
                          title={warnings.join(' · ')}
                        >
                          {warnings.length} print-spec advisory: {warnings[0]}
                        </p>
                      ) : null}

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        {retailRange && offer.marginSummary ? (
                          <>
                            <span className="font-semibold text-white">
                              Retail: {retailRange}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                offer.marginSummary.allVariantsMeetFloor
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {(offer.marginSummary.minMarginBps / 100).toFixed(1)}% min margin
                            </span>
                          </>
                        ) : (
                          <span className="font-semibold text-emerald-300">
                            {formatVariantPriceRange(offer.variants, offer.currency)}{' '}
                            <span className="font-normal text-slate-400">
                              base unit cost (excl. shipping)
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                    <Link
                      href={detailUrl}
                      className="text-xs text-slate-300 underline hover:text-emerald-300"
                    >
                      Configure another variant set
                    </Link>

                    <div className="flex items-center gap-2">
                      {canOperate ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRefreshOfferPrices(offer)}
                            className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                          >
                            Refresh Prices
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteOffer(offer)}
                            className="rounded border border-rose-800/70 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </>
                      ) : null}
                      <Link
                        href={`/offers/${offer.id}`}
                        className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Manage →
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : visibleBundles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
          <p className="text-sm text-slate-300">
            {bundles.length === 0
              ? 'No Product Bundles created yet.'
              : 'No bundles matched the active status filter.'}
          </p>
          <Link
            href="/raw-products"
            className="mt-3 inline-block rounded bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            Browse Raw Products
          </Link>
        </div>
      ) : (
        <div data-testid="bundles-list" className="grid gap-4 md:grid-cols-2">
          {visibleBundles.map((bundle) => {
            const isBusy = busyId === bundle.id;
            const eligibility = bundle.publishingEligibility ?? 'LIVE_READY';
            const eligibilityBadge = formatPublishingEligibilityBadge(eligibility);
            const warnings = bundle.unverifiedPrintSpecWarnings ?? [];
            const boundPrimaryIds = bundle.items
              .map((item) => item.creativeBinding?.primaryMockupAssetId ?? null)
              .filter((id): id is string => Boolean(id))
              .slice(0, 3);

            return (
              <article
                key={bundle.id}
                data-testid="bundle-card"
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div className="flex gap-4">
                  <Link
                    href={`/bundles/${bundle.id}`}
                    className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-100 p-1"
                  >
                    {boundPrimaryIds.length > 0 ? (
                      <div
                        className={`grid h-full w-full gap-0.5 ${
                          boundPrimaryIds.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                      >
                        {boundPrimaryIds.map((mockupId) => (
                          <img
                            key={mockupId}
                            src={`/api/creative/mockups/${encodeURIComponent(mockupId)}/image`}
                            alt={bundle.title}
                            className="h-full w-full rounded-sm object-contain"
                          />
                        ))}
                      </div>
                    ) : (
                      <span className="px-1.5 text-center text-[10px] font-medium text-slate-500">
                        No Mockups
                      </span>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                          Market Lock: {bundle.country} / {bundle.currency}
                        </span>
                        <Link href={`/bundles/${bundle.id}`}>
                          <h2 className="mt-0.5 truncate text-lg font-semibold text-white hover:text-emerald-300">
                            {bundle.title}
                          </h2>
                        </Link>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            bundle.status === 'READY_FOR_REVIEW'
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                          }`}
                        >
                          {bundle.status}
                        </span>
                        <span
                          data-testid="bundle-card-eligibility-badge"
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${eligibilityBadge.className}`}
                        >
                          {eligibilityBadge.label}
                        </span>
                        <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] text-slate-300">
                          {bundle.items.length} item(s)
                        </span>
                      </div>
                    </div>

                    {warnings.length > 0 ? (
                      <p
                        className={`mt-2 truncate rounded border px-2 py-1 text-[11px] ${
                          eligibility === 'BLOCKED'
                            ? 'border-rose-700/50 bg-rose-950/30 text-rose-200'
                            : 'border-amber-700/50 bg-amber-950/30 text-amber-200'
                        }`}
                        title={warnings.join(' · ')}
                      >
                        {warnings.length} print-spec advisory: {warnings[0]}
                      </p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      {bundle.marginSummary ? (
                        <>
                          <span className="font-semibold text-white">
                            Retail: {formatMoney(bundle.marginSummary.bundleRetailPriceCents, bundle.currency)}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              bundle.marginSummary.meetsFloor
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {(bundle.marginSummary.worstCaseGrossMarginBps / 100).toFixed(1)}% worst-case
                          </span>
                        </>
                      ) : (
                        <span className="font-semibold text-emerald-300">
                          {formatBundlePriceRange(bundle)}{' '}
                          <span className="font-normal text-slate-400">
                            combined base cost (excl. shipping)
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
                  {canOperate ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy || bundle.items.length === 0}
                        onClick={() => void handleRefreshBundlePrices(bundle)}
                        className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                      >
                        Refresh Prices
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteBundle(bundle)}
                        className="rounded border border-rose-800/70 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </>
                  ) : null}
                  <Link
                    href={`/bundles/${bundle.id}`}
                    className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Manage Bundle →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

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
import { useState } from 'react';

export interface OffersAndBundlesClientProps {
  readonly initialTab: 'offers' | 'bundles';
  readonly initialOffers: PaginatedProductOffersResponseDto;
  readonly initialBundles: PaginatedProductBundlesResponseDto;
  readonly userRoles: readonly Role[];
}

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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

        <div className="flex items-center gap-2">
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
            href="/raw-products"
            className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            + Browse Raw Products
          </Link>
        </div>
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
        offers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
            <p className="text-sm text-slate-300">
              No Single Product Offers saved yet.
            </p>
            <Link
              href="/raw-products"
              className="mt-3 inline-block rounded bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Browse Raw Products
            </Link>
          </div>
        ) : (
          <div data-testid="offers-list" className="grid gap-4 md:grid-cols-2">
            {offers.map((offer) => {
              const detailUrl = `/raw-products/${encodeURIComponent(offer.provider)}/${encodeURIComponent(offer.catalogUid)}/${encodeURIComponent(offer.externalFamilyKey)}?country=${encodeURIComponent(offer.country)}&currency=${encodeURIComponent(offer.currency)}`;
              const isBusy = busyId === offer.id;
              return (
                <article
                  key={offer.id}
                  data-testid="offer-card"
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                          {offer.brand ?? offer.catalogUid} &bull; {offer.country} /{' '}
                          {offer.currency}
                        </span>
                        <Link href={`/offers/${offer.id}`}>
                          <h2 className="mt-1 text-lg font-semibold text-white hover:text-emerald-300">
                            {offer.title}
                          </h2>
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {offer.familyName}
                          {offer.printPlacementLabel
                            ? ` · ${offer.printPlacementLabel}`
                            : ''}
                        </p>
                      </div>
                      <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-xs text-slate-300">
                        {offer.variants.length} variants
                      </span>
                    </div>

                    <p className="mt-3 text-sm font-semibold text-emerald-300">
                      {formatVariantPriceRange(offer.variants, offer.currency)}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        base unit cost (excl. shipping)
                      </span>
                    </p>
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
      ) : bundles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
          <p className="text-sm text-slate-300">
            No Product Bundles created yet.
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
          {bundles.map((bundle) => {
            const isBusy = busyId === bundle.id;
            return (
              <article
                key={bundle.id}
                data-testid="bundle-card"
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                        Market Lock: {bundle.country} / {bundle.currency}
                      </span>
                      <Link href={`/bundles/${bundle.id}`}>
                        <h2 className="mt-1 text-lg font-semibold text-white hover:text-emerald-300">
                          {bundle.title}
                        </h2>
                      </Link>
                    </div>
                    <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-xs text-slate-300">
                      {bundle.items.length} item(s)
                    </span>
                  </div>

                  <p className="mt-3 text-sm font-semibold text-emerald-300">
                    {formatBundlePriceRange(bundle)}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      combined base cost (excl. shipping)
                    </span>
                  </p>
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

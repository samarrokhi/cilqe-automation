'use client';

import type { ProductOfferDto, Role } from '@cilqe/generated-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { resolveSwatchHex } from '@/components/ProductFamilyVisual';

export interface OfferDetailClientProps {
  readonly initialOffer: ProductOfferDto;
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

export function OfferDetailClient({
  initialOffer,
  userRoles,
}: OfferDetailClientProps) {
  const router = useRouter();
  const canOperate =
    userRoles.includes('operator') || userRoles.includes('admin');

  const [offer, setOffer] = useState<ProductOfferDto>(initialOffer);
  const [title, setTitle] = useState(initialOffer.title);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const liveDetailHref =
    `/raw-products/${encodeURIComponent(offer.provider)}/${encodeURIComponent(offer.catalogUid)}/${encodeURIComponent(offer.externalFamilyKey)}` +
    `?country=${encodeURIComponent(offer.country)}&currency=${encodeURIComponent(offer.currency)}`;

  async function handleRename(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: title.trim() }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductOfferDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to rename offer.');
        return;
      }
      setOffer(body);
      setTitle(body.title);
      setFeedback('Renamed Single Product Offer.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveVariant(uid: string) {
    const remaining = offer.variants
      .filter((v) => v.externalProductUid !== uid)
      .map((v) => v.externalProductUid);
    if (remaining.length === 0) {
      setError('An offer must retain at least 1 variant.');
      return;
    }

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ variantUids: remaining }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductOfferDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to remove variant.');
        return;
      }
      setOffer(body);
      setFeedback(`Removed variant (${body.variants.length} remaining).`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRefreshPrices() {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}/refresh-live`,
        { method: 'POST' },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        setError(body.message ?? 'Failed to refresh live prices.');
        return;
      }
      const body = (await res.json()) as {
        offer: ProductOfferDto;
        refreshedCount: number;
      };
      setOffer(body.offer);
      setFeedback(
        `Refreshed ${body.refreshedCount} variant price(s) for ${offer.country}/${offer.currency}.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setError('Failed to delete offer.');
        return;
      }
      router.push('/offers');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <Link
            href="/offers"
            className="text-xs font-medium text-emerald-400 hover:underline"
          >
            &larr; Back to Offers &amp; Bundles
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-white">{offer.title}</h1>
          <p className="mt-1 text-xs text-slate-400">
            {offer.familyName} &bull; {offer.provider.toUpperCase()} &bull;{' '}
            <code>{offer.catalogUid}</code> &bull; Market:{' '}
            <strong>
              {offer.country}/{offer.currency}
            </strong>
            {offer.printPlacementLabel ? ` · ${offer.printPlacementLabel}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={liveDetailHref}
            className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/60"
          >
            Configure Another Variant Set →
          </Link>
          {canOperate ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRefreshPrices()}
                className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Refresh Prices
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete()}
                className="rounded-md border border-rose-800/70 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
              >
                Delete Offer
              </button>
            </>
          ) : null}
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

      {canOperate ? (
        <form
          onSubmit={(e) => void handleRename(e)}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
        >
          <label className="flex-1 text-xs text-slate-400">
            Offer Title
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:border-emerald-500/60 disabled:opacity-50"
          >
            Save Name
          </button>
        </form>
      ) : null}

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Selected Variants ({offer.variants.length})
          </h2>
          <span className="text-xs text-slate-400">
            Base unit cost (excl. shipping) · {offer.country}/{offer.currency}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3">Variant</th>
                <th className="py-2 pr-3">Product UID</th>
                <th className="py-2 pr-3">Weight</th>
                <th className="py-2 pr-3">Base Unit Cost</th>
                <th className="py-2 pr-3">Price Fetched</th>
                {canOperate ? <th className="py-2 text-right">Action</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {offer.variants.map((v) => (
                <tr key={v.externalProductUid}>
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2 font-medium text-white">
                      <span
                        className="inline-block h-3 w-3 rounded-full border border-slate-600"
                        style={{
                          backgroundColor: resolveSwatchHex(v.title, v.colorHex),
                        }}
                      />
                      <span>{v.title}</span>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">
                    <code>{v.externalProductUid}</code>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    {v.weightGrams ? `${v.weightGrams} g` : '—'}
                  </td>
                  <td className="py-2.5 pr-3 font-semibold text-emerald-300">
                    {formatMoney(v.unitCostCents, v.currency)}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">
                    {new Date(v.priceFetchedAt).toLocaleString()}
                  </td>
                  {canOperate ? (
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        disabled={busy || offer.variants.length <= 1}
                        onClick={() => void handleRemoveVariant(v.externalProductUid)}
                        title={
                          offer.variants.length <= 1
                            ? 'At least 1 variant must remain'
                            : 'Remove variant from offer'
                        }
                        className="rounded border border-rose-800/60 px-2 py-0.5 text-[11px] text-rose-300 hover:bg-rose-950/40 disabled:opacity-40"
                      >
                        Remove
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

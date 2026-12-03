'use client';

import type {
  ProductBundleDto,
  ProductBundleItemDto,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { resolveSwatchHex } from '@/components/ProductFamilyVisual';

export interface BundleDetailClientProps {
  readonly initialBundle: ProductBundleDto;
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

export function BundleDetailClient({
  initialBundle,
  userRoles,
}: BundleDetailClientProps) {
  const router = useRouter();
  const canOperate =
    userRoles.includes('operator') || userRoles.includes('admin');

  const [bundle, setBundle] = useState<ProductBundleDto>(initialBundle);
  const [title, setTitle] = useState(initialBundle.title);
  const [itemEdits, setItemEdits] = useState<
    Record<string, { label: string; quantity: number }>
  >(() => {
    const map: Record<string, { label: string; quantity: number }> = {};
    for (const item of initialBundle.items) {
      map[item.id] = { label: item.label, quantity: item.quantity };
    }
    return map;
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function syncBundleState(next: ProductBundleDto) {
    setBundle(next);
    setTitle(next.title);
    const map: Record<string, { label: string; quantity: number }> = {};
    for (const item of next.items) {
      map[item.id] = { label: item.label, quantity: item.quantity };
    }
    setItemEdits(map);
  }

  const distinctCatalogs = useMemo(
    () => new Set(bundle.items.map((i) => i.catalogUid)),
    [bundle.items],
  );

  const combinedCostRange = useMemo(() => {
    if (bundle.items.length === 0) return null;
    let minSum = 0;
    let maxSum = 0;
    for (const item of bundle.items) {
      const costs = item.variants.map((v) => v.unitCostCents);
      minSum += Math.min(...costs) * item.quantity;
      maxSum += Math.max(...costs) * item.quantity;
    }
    return { minSum, maxSum };
  }, [bundle.items]);

  async function handleRenameBundle(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: title.trim() }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductBundleDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to rename bundle.');
        return;
      }
      syncBundleState(body);
      setFeedback('Renamed Product Bundle.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveItemMeta(item: ProductBundleItemDto) {
    const draft = itemEdits[item.id];
    if (!draft || !draft.label.trim()) return;

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/items/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            label: draft.label.trim(),
            quantity: Math.max(1, Math.floor(draft.quantity || 1)),
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductBundleDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to update bundle item.');
        return;
      }
      syncBundleState(body);
      setFeedback(`Updated item "${draft.label.trim()}".`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveItemVariant(
    item: ProductBundleItemDto,
    uid: string,
  ) {
    const remaining = item.variants
      .filter((v) => v.externalProductUid !== uid)
      .map((v) => v.externalProductUid);
    if (remaining.length === 0) {
      setError('A bundle item must retain at least 1 variant.');
      return;
    }

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/items/${encodeURIComponent(item.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ variantUids: remaining }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductBundleDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to remove variant from bundle item.');
        return;
      }
      syncBundleState(body);
      setFeedback(`Removed variant from "${item.label}".`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveItem(item: ProductBundleItemDto) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/items/${encodeURIComponent(item.id)}`,
        { method: 'DELETE' },
      );
      const body = (await res.json().catch(() => ({}))) as ProductBundleDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to remove bundle item.');
        return;
      }
      syncBundleState(body);
      setFeedback(`Removed item "${item.label}".`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRefreshBundlePrices() {
    setBusy(true);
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
      const body = (await res.json()) as {
        bundle: ProductBundleDto;
        refreshedCount: number;
      };
      syncBundleState(body.bundle);
      setFeedback(
        `Refreshed ${body.refreshedCount} variant price(s) across bundle items.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteBundle() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setError('Failed to delete bundle.');
        return;
      }
      router.push('/offers?tab=bundles');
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
            href="/offers?tab=bundles"
            className="text-xs font-medium text-emerald-400 hover:underline"
          >
            &larr; Back to Offers &amp; Bundles
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-white">{bundle.title}</h1>
          <p className="mt-1 text-xs text-slate-400">
            Locked Market:{' '}
            <strong>
              {bundle.country}/{bundle.currency}
            </strong>{' '}
            &bull; {bundle.items.length} item(s)
            {combinedCostRange
              ? ` · Combined base cost (excl. shipping): ${
                  combinedCostRange.minSum === combinedCostRange.maxSum
                    ? formatMoney(combinedCostRange.minSum, bundle.currency)
                    : `${formatMoney(combinedCostRange.minSum, bundle.currency)} – ${formatMoney(combinedCostRange.maxSum, bundle.currency)}`
                }`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/raw-products?country=${encodeURIComponent(bundle.country)}&currency=${encodeURIComponent(bundle.currency)}`}
            className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/60"
          >
            + Add More Products
          </Link>
          {canOperate ? (
            <>
              <button
                type="button"
                disabled={busy || bundle.items.length === 0}
                onClick={() => void handleRefreshBundlePrices()}
                className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Refresh Prices
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteBundle()}
                className="rounded-md border border-rose-800/70 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
              >
                Delete Bundle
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

      {distinctCatalogs.size > 1 ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <strong>Split-Shipping Notice:</strong> This bundle combines items across{' '}
          {distinctCatalogs.size} product categories ({[...distinctCatalogs].join(', ')}).
          Gelato may fulfill these from separate facilities with separate carrier charges when
          calculating Stage 2 retail margins.
        </div>
      ) : null}

      {canOperate ? (
        <form
          onSubmit={(e) => void handleRenameBundle(e)}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
        >
          <label className="flex-1 text-xs text-slate-400">
            Bundle Title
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
            Save Bundle Name
          </button>
        </form>
      ) : null}

      {bundle.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center">
          <p className="text-sm text-slate-300">
            This bundle currently has no items.
          </p>
          <Link
            href={`/raw-products?country=${encodeURIComponent(bundle.country)}&currency=${encodeURIComponent(bundle.currency)}`}
            className="mt-3 inline-block rounded bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            Browse Raw Products
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {bundle.items.map((item, idx) => {
            const draft = itemEdits[item.id] ?? {
              label: item.label,
              quantity: item.quantity,
            };
            const liveHref =
              `/raw-products/${encodeURIComponent(item.provider)}/${encodeURIComponent(item.catalogUid)}/${encodeURIComponent(item.externalFamilyKey)}` +
              `?country=${encodeURIComponent(bundle.country)}&currency=${encodeURIComponent(bundle.currency)}`;

            return (
              <section
                key={item.id}
                data-testid={`bundle-item-${idx}`}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Item #{idx + 1} &bull; {item.brand ?? item.catalogUid} &bull;{' '}
                      {item.familyName}
                    </span>
                    <h2 className="mt-1 text-base font-semibold text-white">
                      {item.label}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {item.variants.length} selected variant(s) &bull; Quantity:{' '}
                      <strong>{item.quantity}</strong>
                      {item.printPlacementLabel
                        ? ` · ${item.printPlacementLabel}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={liveHref}
                      className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:border-emerald-500/60"
                    >
                      Configure Another Variant Set →
                    </Link>
                    {canOperate ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemoveItem(item)}
                        className="rounded border border-rose-800/70 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
                      >
                        Remove Item
                      </button>
                    ) : null}
                  </div>
                </div>

                {canOperate ? (
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    <label className="flex-1 text-xs text-slate-400">
                      Item Label
                      <input
                        type="text"
                        value={draft.label}
                        onChange={(e) =>
                          setItemEdits((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, label: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      />
                    </label>
                    <label className="w-24 text-xs text-slate-400">
                      Quantity
                      <input
                        type="number"
                        min={1}
                        value={draft.quantity}
                        onChange={(e) =>
                          setItemEdits((prev) => ({
                            ...prev,
                            [item.id]: {
                              ...draft,
                              quantity: Math.max(1, Number(e.target.value) || 1),
                            },
                          }))
                        }
                        className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveItemMeta(item)}
                      className="rounded bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                    >
                      Update Item
                    </button>
                  </div>
                ) : null}

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3">Variant</th>
                        <th className="py-2 pr-3">Product UID</th>
                        <th className="py-2 pr-3">Base Unit Cost</th>
                        {canOperate ? <th className="py-2 text-right">Action</th> : null}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {item.variants.map((v) => (
                        <tr key={v.externalProductUid}>
                          <td className="py-2 pr-3">
                            <div className="flex items-center gap-2 font-medium text-white">
                              <span
                                className="inline-block h-3 w-3 rounded-full border border-slate-600"
                                style={{
                                  backgroundColor: resolveSwatchHex(
                                    v.title,
                                    v.colorHex,
                                  ),
                                }}
                              />
                              <span>{v.title}</span>
                            </div>
                          </td>
                          <td className="py-2 pr-3 text-slate-400">
                            <code>{v.externalProductUid}</code>
                          </td>
                          <td className="py-2 pr-3 font-semibold text-emerald-300">
                            {formatMoney(v.unitCostCents, v.currency)}
                          </td>
                          {canOperate ? (
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                disabled={busy || item.variants.length <= 1}
                                onClick={() =>
                                  void handleRemoveItemVariant(
                                    item,
                                    v.externalProductUid,
                                  )
                                }
                                title={
                                  item.variants.length <= 1
                                    ? 'At least 1 variant must remain'
                                    : 'Remove variant from item'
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
            );
          })}
        </div>
      )}
    </div>
  );
}

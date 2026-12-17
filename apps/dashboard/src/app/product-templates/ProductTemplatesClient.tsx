'use client';

import type {
  CilqeProductTemplateDto,
  CilqeProductTemplateStatus,
  PaginatedProductTemplatesResponseDto,
  ProductBundleDto,
  ProductOfferDto,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { formatPublishingEligibilityBadge } from '@/lib/print-spec-ui-helpers';

export interface ProductTemplatesClientProps {
  readonly initialTemplates: PaginatedProductTemplatesResponseDto;
  readonly initialBundles: readonly ProductBundleDto[];
  readonly userRoles: readonly Role[];
}

const MARKET_PRESETS = [
  { id: 'DE-EUR', label: 'DE · EUR', country: 'DE', currency: 'EUR' },
  { id: 'US-USD', label: 'US · USD', country: 'US', currency: 'USD' },
  { id: 'GB-GBP', label: 'GB · GBP', country: 'GB', currency: 'GBP' },
] as const;

type StatusTab = 'ALL' | CilqeProductTemplateStatus;

export function ProductTemplatesClient({
  initialTemplates,
  initialBundles,
  userRoles,
}: ProductTemplatesClientProps) {
  const router = useRouter();
  const canOperate = userRoles.includes('operator') || userRoles.includes('admin');
  const isAdmin = userRoles.includes('admin');

  const [templates, setTemplates] = useState<CilqeProductTemplateDto[]>([
    ...initialTemplates.items,
  ]);
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Stamp modal state (Offer or Bundle)
  const [stampModal, setStampModal] = useState<{
    mode: 'offer' | 'bundle';
    template: CilqeProductTemplateDto;
  } | null>(null);
  const [marketId, setMarketId] = useState<string>('DE-EUR');
  const [offerTitle, setOfferTitle] = useState('');
  const [bundleMode, setBundleMode] = useState<'existing' | 'new'>(
    initialBundles.length > 0 ? 'existing' : 'new',
  );
  const [bundleId, setBundleId] = useState(initialBundles[0]?.id ?? '');
  const [newBundleTitle, setNewBundleTitle] = useState('');
  const [bundleItemQty, setBundleItemQty] = useState(1);
  const [stamping, setStamping] = useState(false);

  const selectedMarket = useMemo(
    () => MARKET_PRESETS.find((m) => m.id === marketId) ?? MARKET_PRESETS[0],
    [marketId],
  );

  const matchingBundlesForMarket = useMemo(
    () =>
      initialBundles.filter(
        (b) =>
          b.country === selectedMarket.country &&
          b.currency === selectedMarket.currency,
      ),
    [initialBundles, selectedMarket],
  );

  const counts = useMemo(() => {
    const tally = { ALL: templates.length, ACTIVE: 0, DRAFT: 0, ARCHIVED: 0 };
    for (const t of templates) {
      tally[t.status] = (tally[t.status] ?? 0) + 1;
    }
    return tally;
  }, [templates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (statusTab !== 'ALL' && tpl.status !== statusTab) return false;
      if (!q) return true;
      const hay = `${tpl.title} ${tpl.slug ?? ''} ${tpl.familyName} ${tpl.brand ?? ''} ${tpl.category}`.toLowerCase();
      return hay.includes(q);
    });
  }, [templates, statusTab, search]);

  function openStampModal(mode: 'offer' | 'bundle', template: CilqeProductTemplateDto) {
    setError(null);
    setStampModal({ mode, template });
    setOfferTitle(`${template.title} (DE)`);
    setNewBundleTitle(`${template.title} Bundle`);
    if (matchingBundlesForMarket.length > 0) {
      setBundleMode('existing');
      setBundleId(matchingBundlesForMarket[0]!.id);
    } else {
      setBundleMode('new');
    }
  }

  async function handleConfirmStamp(e: FormEvent) {
    e.preventDefault();
    if (!stampModal) return;

    setStamping(true);
    setError(null);
    try {
      const payload =
        stampModal.mode === 'offer'
          ? {
              mode: 'offer',
              country: selectedMarket.country,
              currency: selectedMarket.currency,
              title: offerTitle.trim() || `${stampModal.template.title} (${selectedMarket.country})`,
            }
          : {
              mode: 'bundle',
              country: selectedMarket.country,
              currency: selectedMarket.currency,
              ...(bundleMode === 'existing' && bundleId
                ? { bundleId }
                : {
                    newBundleTitle:
                      newBundleTitle.trim() ||
                      `${stampModal.template.title} Bundle (${selectedMarket.country})`,
                  }),
              label: stampModal.template.title,
              quantity: Math.max(1, Math.floor(bundleItemQty || 1)),
            };

      const res = await fetch(
        `/api/merchandising/product-templates/${encodeURIComponent(stampModal.template.id)}/stamp`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const data = (await res.json().catch(() => ({}))) as
        | ProductOfferDto
        | ProductBundleDto
        | { message?: string };
      if (!res.ok) {
        setError(
          ('message' in data && data.message) ||
            'Failed to stamp Product Template with live supplier pricing.',
        );
        return;
      }

      setStampModal(null);
      if (stampModal.mode === 'offer') {
        router.push(`/offers/${(data as ProductOfferDto).id}`);
      } else {
        router.push(`/bundles/${(data as ProductBundleDto).id}`);
      }
    } finally {
      setStamping(false);
    }
  }

  async function handleDelete(tpl: CilqeProductTemplateDto) {
    setBusyId(tpl.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/merchandising/product-templates/${encodeURIComponent(tpl.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setError(`Failed to delete template "${tpl.title}".`);
        return;
      }
      setTemplates((prev) => prev.filter((item) => item.id !== tpl.id));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      ) : null}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/60 p-1">
          {(['ALL', 'ACTIVE', 'DRAFT', 'ARCHIVED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusTab(tab)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                statusTab === tab
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {tab === 'ALL' ? 'All' : tab} ({counts[tab]})
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search product templates..."
          className="w-full max-w-xs rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      {/* Empty State vs Card Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-10 text-center">
          <p className="text-sm font-medium text-slate-200">
            {templates.length === 0
              ? 'No Cilqe Product Templates defined yet.'
              : 'No templates matched the active filter.'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Use the 5-step wizard to select a supplier blank, add storefront copy &amp; size guide,
            and calibrate photoreal print zones.
          </p>
          {canOperate ? (
            <Link
              href="/product-templates/new"
              className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Create Your First Cilqe Product Template &rarr;
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tpl) => {
            const uniqueSwatches = [
              ...new Set(
                tpl.variants
                  .map((v) => v.colorHex)
                  .filter((hex): hex is string => Boolean(hex)),
              ),
            ];
            const isBusy = busyId === tpl.id;
            const eligibility = tpl.publishingEligibility ?? 'LIVE_READY';
            const eligibilityBadge = formatPublishingEligibilityBadge(eligibility);

            return (
              <article
                key={tpl.id}
                data-testid="product-template-card"
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-emerald-700/60"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          tpl.status === 'ACTIVE'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : tpl.status === 'DRAFT'
                              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                              : 'border-slate-700 bg-slate-800 text-slate-400'
                        }`}
                      >
                        {tpl.status === 'DRAFT'
                          ? `DRAFT · Step ${tpl.wizardStep}/5`
                          : tpl.status}
                      </span>
                      <span
                        data-testid="template-publishing-eligibility-badge"
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${eligibilityBadge.className}`}
                      >
                        {eligibilityBadge.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="rounded bg-slate-800 px-2 py-0.5 uppercase text-slate-300">
                        {tpl.category}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-emerald-300">
                        {tpl.studioBlankBaseIds.length} blank base(s)
                      </span>
                    </div>
                  </div>

                  <div>
                    <h2 className="text-base font-semibold text-white">{tpl.title}</h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {tpl.brand ? `${tpl.brand} · ` : ''}
                      {tpl.familyName}
                    </p>
                  </div>

                  {/* Swatches & Stats */}
                  <div className="space-y-1.5 text-xs text-slate-300">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{tpl.variants.length} curated SKU(s)</span>
                      {uniqueSwatches.slice(0, 10).map((hex) => (
                        <span
                          key={hex}
                          title={hex}
                          className="h-3.5 w-3.5 rounded-full border border-slate-600"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      {uniqueSwatches.length > 10 ? (
                        <span className="text-[10px] text-slate-400">
                          +{uniqueSwatches.length - 10}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-400">
                      {tpl.printZones.length > 0 ? (
                        tpl.printZones.map((pz) => (
                          <span
                            key={pz.placement}
                            className="rounded border border-slate-800 bg-slate-950/70 px-2 py-0.5"
                          >
                            {pz.placement}: {pz.widthInches}&times;{pz.heightInches}&Prime; @{' '}
                            {pz.minDpi} DPI
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-500">No print zones calibrated yet</span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-400">
                      {tpl.sizeGuide.rows.length > 0
                        ? `Size Guide: ${tpl.sizeGuide.rows.length} measurement row(s) (${tpl.sizeGuide.unit})`
                        : 'No size guide rows added'}
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                  {tpl.status === 'DRAFT' ? (
                    <Link
                      href={`/product-templates/${encodeURIComponent(tpl.id)}`}
                      className="rounded-md bg-amber-600/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500"
                    >
                      Resume Wizard (Step {tpl.wizardStep}/5) &rarr;
                    </Link>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {canOperate ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openStampModal('offer', tpl)}
                            className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                          >
                            Create Offer &rarr;
                          </button>
                          <button
                            type="button"
                            onClick={() => openStampModal('bundle', tpl)}
                            className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/60"
                          >
                            Add to Bundle
                          </button>
                        </>
                      ) : null}
                      <Link
                        href={`/product-templates/${encodeURIComponent(tpl.id)}`}
                        className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-500 hover:text-white"
                      >
                        Edit
                      </Link>
                    </div>
                  )}

                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(tpl)}
                      className="rounded border border-rose-800/60 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Offer / Add to Bundle Modal */}
      {stampModal ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <form
            onSubmit={(e) => void handleConfirmStamp(e)}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">
                  {stampModal.mode === 'offer'
                    ? 'Create Offer from Template'
                    : 'Add Template to Bundle'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {stampModal.template.title} &bull; fetches live Gelato costs for selected market
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStampModal(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>

            {stampModal.template.publishingEligibility === 'BLOCKED' ||
            stampModal.template.publishingEligibility === 'SAMPLE_ONLY' ||
            (stampModal.template.unverifiedPrintSpecWarnings?.length ?? 0) > 0 ? (
              <div
                data-testid="stamp-modal-eligibility-warning"
                className={`rounded-lg border p-3 text-[11px] ${
                  stampModal.template.publishingEligibility === 'BLOCKED'
                    ? 'border-rose-700/60 bg-rose-950/40 text-rose-200'
                    : 'border-amber-700/60 bg-amber-950/40 text-amber-200'
                }`}
              >
                <p className="font-semibold">
                  Inherited Print Spec Gate:{' '}
                  {
                    formatPublishingEligibilityBadge(
                      stampModal.template.publishingEligibility ?? 'LIVE_READY',
                    ).label
                  }
                </p>
                {stampModal.template.publishingEligibility === 'BLOCKED' ? (
                  <p className="mt-1">
                    Review submission (<code>READY_FOR_REVIEW</code>) is blocked until a supplier
                    guide or sample verification is recorded on this template.
                  </p>
                ) : stampModal.template.publishingEligibility === 'SAMPLE_ONLY' ? (
                  <p className="mt-1">
                    Restricted to Sample Only (dry-run review) until verified or overridden by an
                    admin.
                  </p>
                ) : (
                  <p className="mt-1">
                    {stampModal.template.unverifiedPrintSpecWarnings?.[0]}
                  </p>
                )}
              </div>
            ) : null}

            <label className="block text-xs text-slate-300">
              Target Market
              <select
                value={marketId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setMarketId(nextId);
                  const next = MARKET_PRESETS.find((m) => m.id === nextId) ?? MARKET_PRESETS[0];
                  setOfferTitle(`${stampModal.template.title} (${next.country})`);
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {MARKET_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            {stampModal.mode === 'offer' ? (
              <label className="block text-xs text-slate-300">
                Offer Title
                <input
                  type="text"
                  required
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </label>
            ) : (
              <div className="space-y-3">
                <div className="flex gap-3 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={bundleMode === 'existing'}
                      disabled={matchingBundlesForMarket.length === 0}
                      onChange={() => setBundleMode('existing')}
                    />
                    <span>Existing ({matchingBundlesForMarket.length})</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={bundleMode === 'new'}
                      onChange={() => setBundleMode('new')}
                    />
                    <span>New Bundle</span>
                  </label>
                </div>

                {bundleMode === 'existing' && matchingBundlesForMarket.length > 0 ? (
                  <label className="block text-xs text-slate-300">
                    Bundle ({selectedMarket.country}/{selectedMarket.currency})
                    <select
                      value={bundleId}
                      onChange={(e) => setBundleId(e.target.value)}
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    >
                      {matchingBundlesForMarket.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="block text-xs text-slate-300">
                    New Bundle Title
                    <input
                      type="text"
                      required
                      value={newBundleTitle}
                      onChange={(e) => setNewBundleTitle(e.target.value)}
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </label>
                )}

                <label className="block text-xs text-slate-300">
                  Item Quantity
                  <input
                    type="number"
                    min={1}
                    value={bundleItemQty}
                    onChange={(e) => setBundleItemQty(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1 w-24 rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStampModal(null)}
                className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={stamping}
                className="rounded-md bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {stamping ? 'Fetching Live Costs...' : 'Confirm & Create →'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

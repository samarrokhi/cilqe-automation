'use client';

import type {
  BlankCategory,
  RawProductFamilyDto,
  RawProductFamilyStatus,
  RawProductIngestionRunDto,
  RawProductVariantDto,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';

export interface RawProductFamilyDetailClientProps {
  readonly initialFamily: RawProductFamilyDto;
  readonly userRoles: readonly Role[];
}

const CATEGORIES: readonly BlankCategory[] = [
  'mug',
  't-shirt',
  'hoodie',
  'poster',
  'tote',
  'phone-case',
  'pillow',
  'uncategorized',
];

const SIZE_ORDER = ['xxs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl', '5xl'];

function formatMoney(cents: number, currency: string): string {
  return `${(cents / 100).toFixed(2)} ${currency}`;
}

function isAvailableInCountry(
  variant: RawProductVariantDto,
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
    axes.find((a) => a !== colorLike && /size|format|orientation|model/i.test(a)) ??
    axes.find((a) => a !== colorLike) ??
    null;
  return { rowAxis: colorLike, colAxis: sizeLike };
}

function sortAxisValues(values: readonly string[]): string[] {
  return [...values].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a.toLowerCase());
    const ib = SIZE_ORDER.indexOf(b.toLowerCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

function buildSelectionMap(
  variants: readonly RawProductVariantDto[],
): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const v of variants) {
    map[v.externalProductUid] = v.isSelectedForOffers;
  }
  return map;
}

export function RawProductFamilyDetailClient({
  initialFamily,
  userRoles,
}: RawProductFamilyDetailClientProps) {
  const canMutate = userRoles.includes('operator') || userRoles.includes('admin');
  const isAdmin = userRoles.includes('admin');

  const [family, setFamily] = useState<RawProductFamilyDto>(initialFamily);
  const [name, setName] = useState(initialFamily.name);
  const [category, setCategory] = useState<BlankCategory>(initialFamily.category);
  const [status, setStatus] = useState<RawProductFamilyStatus>(initialFamily.status);
  const [selectionMap, setSelectionMap] = useState<Record<string, boolean>>(() =>
    buildSelectionMap(initialFamily.variants),
  );
  const [targetCountry, setTargetCountry] = useState(
    initialFamily.basePriceSummaries[0]?.country ?? 'DE',
  );

  const [enrichCountry, setEnrichCountry] = useState(
    initialFamily.basePriceSummaries[0]?.country ?? 'DE',
  );
  const [enrichCurrency, setEnrichCurrency] = useState(
    initialFamily.basePriceSummaries[0]?.currency ?? 'EUR',
  );
  const [enrichRun, setEnrichRun] = useState<RawProductIngestionRunDto | null>(null);
  const [enriching, setEnriching] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savingSelection, setSavingSelection] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshFamily() {
    const res = await fetch(
      `/api/catalog/raw-product-families/${encodeURIComponent(family.id)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return;
    const updated = (await res.json()) as RawProductFamilyDto;
    setFamily(updated);
    setName(updated.name);
    setCategory(updated.category);
    setStatus(updated.status);
    setSelectionMap(buildSelectionMap(updated.variants));
  }

  useEffect(() => {
    if (!enrichRun || (enrichRun.status !== 'PENDING' && enrichRun.status !== 'RUNNING')) {
      return;
    }

    const timer = setInterval(async () => {
      const res = await fetch(
        `/api/catalog/raw-product-runs/${encodeURIComponent(enrichRun.runId)}`,
        { cache: 'no-store' },
      );
      if (!res.ok) return;
      const updated = (await res.json()) as RawProductIngestionRunDto;
      setEnrichRun(updated);
      if (updated.status !== 'PENDING' && updated.status !== 'RUNNING') {
        await refreshFamily();
      }
    }, 400);

    return () => clearInterval(timer);
  });

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    setError(null);

    try {
      const res = await fetch(
        `/api/catalog/raw-product-families/${encodeURIComponent(family.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, category, status }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as RawProductFamilyDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to update raw product family.');
        return;
      }
      setFamily(body);
      setName(body.name);
      setCategory(body.category);
      setStatus(body.status);
      setSelectionMap(buildSelectionMap(body.variants));
      setFeedback(`Saved family v${body.version}.`);
    } catch {
      setError('Network error while saving family.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSelections() {
    setSavingSelection(true);
    setFeedback(null);
    setError(null);
    try {
      const variantSelections = family.variants.map((v) => ({
        externalProductUid: v.externalProductUid,
        isSelectedForOffers: Boolean(selectionMap[v.externalProductUid]),
      }));
      const res = await fetch(
        `/api/catalog/raw-product-families/${encodeURIComponent(family.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ variantSelections }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as RawProductFamilyDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to save variant selections.');
        return;
      }
      setFamily(body);
      setSelectionMap(buildSelectionMap(body.variants));
      const count = body.variants.filter((v) => v.isSelectedForOffers).length;
      setFeedback(`Saved variant selection (${count}/${body.variants.length} enabled for offers, v${body.version}).`);
    } catch {
      setError('Network error while saving variant selections.');
    } finally {
      setSavingSelection(false);
    }
  }

  async function handleEnrichPrices(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEnriching(true);
    setFeedback(null);
    setError(null);

    try {
      const res = await fetch(
        `/api/catalog/raw-product-families/${encodeURIComponent(family.id)}/enrich-prices`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': `enrich-ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          },
          body: JSON.stringify({
            country: enrichCountry.trim().toUpperCase(),
            currency: enrichCurrency.trim().toUpperCase(),
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as RawProductIngestionRunDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to start price enrichment.');
        return;
      }
      setEnrichRun(body);
      if (body.status !== 'PENDING' && body.status !== 'RUNNING') {
        await refreshFamily();
      }
    } catch {
      setError('Network error while enriching variant prices.');
    } finally {
      setEnriching(false);
    }
  }

  const normalizedTargetCountry = targetCountry.trim().toUpperCase() || 'DE';

  const selectedUnavailableVariants = useMemo(
    () =>
      family.variants.filter(
        (v) =>
          selectionMap[v.externalProductUid] &&
          !isAvailableInCountry(v, normalizedTargetCountry),
      ),
    [family.variants, selectionMap, normalizedTargetCountry],
  );

  const selectedCount = useMemo(
    () => family.variants.filter((v) => selectionMap[v.externalProductUid]).length,
    [family.variants, selectionMap],
  );

  const matrixModel = useMemo(() => {
    const { rowAxis, colAxis } = pickRowAndColAxes(family.variantAxes);
    if (!rowAxis || !colAxis) return null;

    const rowValues = sortAxisValues([
      ...new Set(
        family.variants
          .map((v) => v.options[rowAxis])
          .filter((val): val is string => Boolean(val)),
      ),
    ]);
    const colValues = sortAxisValues([
      ...new Set(
        family.variants
          .map((v) => v.options[colAxis])
          .filter((val): val is string => Boolean(val)),
      ),
    ]);
    if (rowValues.length === 0 || colValues.length === 0) return null;

    const cellMap = new Map<string, RawProductVariantDto>();
    const rowSwatchMap = new Map<string, string>();
    for (const v of family.variants) {
      const r = v.options[rowAxis];
      const c = v.options[colAxis];
      if (!r || !c) continue;
      cellMap.set(`${r}::${c}`, v);
      if (v.colorHex && !rowSwatchMap.has(r)) {
        rowSwatchMap.set(r, v.colorHex);
      }
    }
    return { rowAxis, colAxis, rowValues, colValues, cellMap, rowSwatchMap };
  }, [family.variantAxes, family.variants]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <Link
            href="/raw-products"
            className="text-xs font-medium text-emerald-400 hover:underline"
          >
            &larr; Back to Raw Products
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-white">{family.name}</h1>
          <p className="mt-1 text-xs text-slate-400">
            {family.provider.toUpperCase()} &bull; Catalog: <code>{family.catalogUid}</code>{' '}
            &bull; Key: <code>{family.externalFamilyKey}</code> &bull;{' '}
            <span data-testid="family-version">v{family.version}</span>
          </p>
        </div>
        <span
          data-testid="family-status"
          className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300"
        >
          {family.status}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-200">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200">
          {feedback}
        </div>
      )}

      {selectedUnavailableVariants.length > 0 && (
        <div
          className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
          data-testid="market-availability-warning"
        >
          <strong>Market Availability Warning ({normalizedTargetCountry}):</strong>{' '}
          {selectedUnavailableVariants.length} currently selected variant(s) are marked as
          not supported for fulfillment in <strong>{normalizedTargetCountry}</strong>. Use{' '}
          <em>Deselect Unavailable</em> below before finalizing this House Blank for{' '}
          {normalizedTargetCountry} offers.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold text-white">Base Price Summaries</h2>
          {family.basePriceSummaries.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">
              No market prices fetched yet. Trigger on-demand enrichment below.
            </p>
          ) : (
            <div className="mt-3 space-y-2" data-testid="base-price-summaries">
              {family.basePriceSummaries.map((s) => (
                <div
                  key={`${s.country}:${s.currency}`}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-200">
                    {s.country} / {s.currency}
                  </span>
                  <span className="text-emerald-300">
                    {s.minUnitCostCents === s.maxUnitCostCents
                      ? formatMoney(s.minUnitCostCents, s.currency)
                      : `${formatMoney(s.minUnitCostCents, s.currency)} – ${formatMoney(s.maxUnitCostCents, s.currency)}`}{' '}
                    <span className="text-slate-400">
                      ({s.pricedVariantCount}/{s.totalVariantCount} variants priced)
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}

          {canMutate && (
            <form
              onSubmit={handleEnrichPrices}
              className="mt-5 space-y-3 border-t border-slate-800 pt-4"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                On-Demand Variant Price Enrichment
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="enrich-country"
                    className="block text-xs text-slate-400"
                  >
                    Country
                  </label>
                  <input
                    id="enrich-country"
                    type="text"
                    maxLength={2}
                    value={enrichCountry}
                    onChange={(e) => setEnrichCountry(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs uppercase text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="enrich-currency"
                    className="block text-xs text-slate-400"
                  >
                    Currency
                  </label>
                  <input
                    id="enrich-currency"
                    type="text"
                    maxLength={3}
                    value={enrichCurrency}
                    onChange={(e) => setEnrichCurrency(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs uppercase text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={enriching}
                className="w-full rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {enriching ? 'Enriching...' : 'Enrich All Variant Prices'}
              </button>
              {enrichRun && (
                <p className="text-xs text-slate-300" data-testid="enrich-run-status">
                  Enrichment run: <strong>{enrichRun.status}</strong> ({enrichRun.country}/
                  {enrichRun.currency})
                </p>
              )}
            </form>
          )}
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold text-white">Curation &amp; House Blank Status</h2>
          <form onSubmit={handleSave} className="mt-3 space-y-3">
            <div>
              <label htmlFor="family-name" className="block text-xs text-slate-400">
                Family Name
              </label>
              <input
                id="family-name"
                type="text"
                value={name}
                disabled={!canMutate}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="family-category" className="block text-xs text-slate-400">
                  Category
                </label>
                <select
                  id="family-category"
                  value={category}
                  disabled={!canMutate}
                  onChange={(e) => setCategory(e.target.value as BlankCategory)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white disabled:opacity-60"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="family-status-select"
                  className="block text-xs text-slate-400"
                >
                  Status
                </label>
                <select
                  id="family-status-select"
                  value={status}
                  disabled={!canMutate}
                  onChange={(e) => setStatus(e.target.value as RawProductFamilyStatus)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white disabled:opacity-60"
                >
                  <option value="IMPORTED">IMPORTED</option>
                  <option value="SHORTLISTED">SHORTLISTED (House Blank)</option>
                  {isAdmin && <option value="ARCHIVED">ARCHIVED</option>}
                </select>
              </div>
            </div>

            {canMutate && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-1.5 text-xs font-semibold text-white transition hover:border-emerald-500/60 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Family'}
              </button>
            )}
          </form>

          <div className="mt-4 border-t border-slate-800 pt-3">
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

      <section
        className="rounded-xl border border-slate-800 bg-slate-900/60 p-5"
        data-testid="variant-selection-matrix"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Offer Variant Matrix ({selectedCount}/{family.variants.length} selected for
              offers)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Choose which Color × Size variants belong in your curated House Blank, and check
              fulfillment availability for your target sales country.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="target-market-country" className="text-xs text-slate-400">
              Target Country:
            </label>
            <input
              id="target-market-country"
              type="text"
              maxLength={2}
              value={targetCountry}
              onChange={(e) => setTargetCountry(e.target.value)}
              className="w-16 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-center text-xs uppercase text-white"
            />
          </div>
        </div>

        {canMutate && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next: Record<string, boolean> = {};
                for (const v of family.variants) {
                  next[v.externalProductUid] =
                    v.status === 'ACTIVE' &&
                    isAvailableInCountry(v, normalizedTargetCountry);
                }
                setSelectionMap(next);
              }}
              className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:border-emerald-500/60"
            >
              Select Available in {normalizedTargetCountry}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectionMap((prev) => {
                  const next = { ...prev };
                  for (const v of family.variants) {
                    if (!isAvailableInCountry(v, normalizedTargetCountry)) {
                      next[v.externalProductUid] = false;
                    }
                  }
                  return next;
                });
              }}
              className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 hover:bg-amber-500/20"
            >
              Deselect Unavailable
            </button>
            <button
              type="button"
              onClick={() => {
                const next: Record<string, boolean> = {};
                for (const v of family.variants) next[v.externalProductUid] = true;
                setSelectionMap(next);
              }}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:text-white"
            >
              Select All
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
            <button
              type="button"
              disabled={savingSelection}
              onClick={handleSaveSelections}
              className="ml-auto rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {savingSelection ? 'Saving...' : 'Save Variant Selection'}
            </button>
          </div>
        )}

        {matrixModel ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4">
                    {matrixModel.rowAxis} \ {matrixModel.colAxis}
                  </th>
                  {matrixModel.colValues.map((col) => (
                    <th key={col} className="px-3 py-2 text-center uppercase">
                      {col}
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
                        <div className="flex items-center gap-2 font-medium text-white">
                          {swatch && (
                            <span
                              className="inline-block h-3.5 w-3.5 rounded-full border border-slate-600"
                              style={{ backgroundColor: swatch }}
                            />
                          )}
                          <span>{row}</span>
                        </div>
                      </td>
                      {matrixModel.colValues.map((col) => {
                        const cell = matrixModel.cellMap.get(`${row}::${col}`);
                        if (!cell) {
                          return (
                            <td key={col} className="px-3 py-2 text-center text-slate-600">
                              —
                            </td>
                          );
                        }
                        const checked = Boolean(selectionMap[cell.externalProductUid]);
                        const avail = isAvailableInCountry(cell, normalizedTargetCountry);
                        const marketPrice =
                          cell.prices.find(
                            (p) => p.country === normalizedTargetCountry,
                          ) ?? cell.prices[0];
                        return (
                          <td key={col} className="px-3 py-2 text-center">
                            <label className="inline-flex cursor-pointer flex-col items-center gap-0.5 rounded border border-slate-800 bg-slate-950/70 px-2 py-1 hover:border-slate-600">
                              <input
                                type="checkbox"
                                disabled={!canMutate}
                                checked={checked}
                                aria-label={`Select ${cell.title}`}
                                onChange={(e) =>
                                  setSelectionMap((prev) => ({
                                    ...prev,
                                    [cell.externalProductUid]: e.target.checked,
                                  }))
                                }
                              />
                              <span className="text-[10px] text-slate-300">
                                {marketPrice
                                  ? formatMoney(
                                      marketPrice.unitCostCents,
                                      marketPrice.currency,
                                    )
                                  : 'Unpriced'}
                              </span>
                              {!avail && (
                                <span
                                  className="text-[10px] font-semibold text-amber-300"
                                  title={`Unavailable in ${normalizedTargetCountry}`}
                                >
                                  ⚠ {normalizedTargetCountry}
                                </span>
                              )}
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
            {family.variants.map((v) => {
              const checked = Boolean(selectionMap[v.externalProductUid]);
              const avail = isAvailableInCountry(v, normalizedTargetCountry);
              return (
                <label
                  key={v.id}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!canMutate}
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
                  {!avail && (
                    <span className="text-[10px] text-amber-300">
                      ⚠ {normalizedTargetCountry}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="text-sm font-semibold text-white">
          Grouped SKU Variants ({family.variants.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3">Selected</th>
                <th className="py-2 pr-3">Variant</th>
                <th className="py-2 pr-3">External Product UID</th>
                <th className="py-2 pr-3">Weight</th>
                <th className="py-2 pr-3">Availability ({normalizedTargetCountry})</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Market Prices</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {family.variants.map((variant) => {
                const selected = Boolean(selectionMap[variant.externalProductUid]);
                const avail = isAvailableInCountry(variant, normalizedTargetCountry);
                return (
                  <tr
                    key={variant.id}
                    data-testid={`raw-variant-row-${variant.externalProductUid}`}
                  >
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          selected
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {selected ? 'YES' : 'NO'}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        {variant.colorHex && (
                          <span
                            className="inline-block h-3.5 w-3.5 rounded-full border border-slate-600"
                            style={{ backgroundColor: variant.colorHex }}
                          />
                        )}
                        <span className="font-medium text-white">{variant.title}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-300">
                      {variant.externalProductUid}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      {variant.weightGrams ? `${variant.weightGrams}g` : '—'}
                    </td>
                    <td className="py-2.5 pr-3">
                      {avail ? (
                        <span className="text-emerald-300">Supported</span>
                      ) : (
                        <span className="text-amber-300">
                          Not supported in {normalizedTargetCountry}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">{variant.status}</td>
                    <td className="py-2.5 text-emerald-300">
                      {variant.prices.length === 0
                        ? 'Not priced'
                        : variant.prices
                            .map(
                              (p) =>
                                `${p.country}: ${formatMoney(p.unitCostCents, p.currency)}`,
                            )
                            .join(' · ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

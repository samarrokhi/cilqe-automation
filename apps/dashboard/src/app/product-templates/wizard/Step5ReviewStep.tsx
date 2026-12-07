'use client';

import type {
  BlankCategory,
  CilqeProductTemplateStatus,
  ProductBundleDto,
  ProductReferencePhotoDto,
  ProductSizeGuideDto,
  ProductTemplateDetailsDto,
  ProductTemplatePrintZoneDto,
  StudioBlankBaseDto,
  TemplateVariantSnapshotDto,
} from '@cilqe/generated-types';
import { useMemo, useState } from 'react';
import {
  extractDistinctColors,
  extractDistinctSizes,
  placementLabel,
} from './wizard-helpers';

export interface Step5ReviewStepProps {
  readonly templateId: string | null;
  readonly status: CilqeProductTemplateStatus;
  readonly title: string;
  readonly familyName: string;
  readonly category: BlankCategory;
  readonly fabricSummary: string | null;
  readonly variants: readonly TemplateVariantSnapshotDto[];
  readonly details: ProductTemplateDetailsDto;
  readonly sizeGuide: ProductSizeGuideDto;
  readonly printZones: readonly ProductTemplatePrintZoneDto[];
  readonly studioBases: readonly StudioBlankBaseDto[];
  readonly referencePhotos?: readonly ProductReferencePhotoDto[];
  readonly externalFamilyKey: string;
  readonly bundles: readonly ProductBundleDto[];
  readonly saving: boolean;
  readonly onSaveDraft: () => Promise<void>;
  readonly onPublishActive: () => Promise<void>;
  readonly onStampOffer: (country: string, currency: string, title: string) => Promise<void>;
  readonly onStampBundle: (input: {
    country: string;
    currency: string;
    bundleId?: string;
    newBundleTitle?: string;
  }) => Promise<void>;
}

const MARKET_PRESETS = [
  { id: 'DE-EUR', label: 'DE · EUR', country: 'DE', currency: 'EUR' },
  { id: 'US-USD', label: 'US · USD', country: 'US', currency: 'USD' },
  { id: 'GB-GBP', label: 'GB · GBP', country: 'GB', currency: 'GBP' },
] as const;

export function Step5ReviewStep({
  templateId,
  status,
  title,
  familyName,
  category,
  fabricSummary,
  variants,
  details,
  sizeGuide,
  printZones,
  studioBases,
  referencePhotos = [],
  externalFamilyKey,
  bundles,
  saving,
  onSaveDraft,
  onPublishActive,
  onStampOffer,
  onStampBundle,
}: Step5ReviewStepProps) {
  const [marketId, setMarketId] = useState<string>('DE-EUR');
  const [offerTitle, setOfferTitle] = useState(() => `${title || familyName} (DE)`);
  const [bundleTitle, setBundleTitle] = useState(() => `${title || familyName} Bundle`);
  const [selectedBundleId, setSelectedBundleId] = useState(bundles[0]?.id ?? '');

  const market = MARKET_PRESETS.find((m) => m.id === marketId) ?? MARKET_PRESETS[0];
  const distinctColors = useMemo(
    () => extractDistinctColors(variants, category, fabricSummary),
    [variants, category, fabricSummary],
  );
  const distinctSizes = useMemo(() => extractDistinctSizes(variants), [variants]);

  const blockers = useMemo(() => {
    const issues: string[] = [];
    if (title.trim().length < 2) issues.push('Enter a Cilqe Product Title (Step 2).');
    if (variants.length === 0) issues.push('Select at least 1 supplier variant (Step 1).');
    if (printZones.length === 0) {
      issues.push('Configure at least 1 print zone (Step 4).');
    } else {
      for (const pz of printZones) {
        const hasPhotoOrBase =
          (pz.referencePhotoIds?.length ?? 0) > 0 ||
          pz.studioBlankBaseIds.length > 0 ||
          referencePhotos.some(
            (p) =>
              p.blankFamilyKey === externalFamilyKey &&
              p.view.toLowerCase() === pz.view.toLowerCase(),
          ) ||
          studioBases.some(
            (b) =>
              b.tintMode !== 'SVG' &&
              b.isActive !== false &&
              b.blankFamilyKey === externalFamilyKey &&
              b.view.toLowerCase() === pz.view.toLowerCase(),
          );
        if (!hasPhotoOrBase) {
          issues.push(
            `Placement "${placementLabel(pz.placement)}" needs at least 1 product reference photo (Step 4).`,
          );
        }
      }
    }
    return issues;
  }, [title, variants.length, printZones, referencePhotos, studioBases, externalFamilyKey]);

  const isApparel = category === 't-shirt' || category === 'hoodie';
  const hasSizeMeasurements = sizeGuide.rows.some((r) =>
    sizeGuide.columns.some((col) => (r.values[col] ?? '').trim().length > 0),
  );

  return (
    <div className="space-y-6 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            5. Review &amp; Create Cilqe Product Template
          </h2>
          <p className="text-xs text-slate-400">
            Verify variants, copy, size guide, and photoreal blank calibration before publishing{' '}
            <code>ACTIVE</code>.
          </p>
        </div>

        <span
          data-testid="step5-status-pill"
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            status === 'ACTIVE'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
          }`}
        >
          {status}
        </span>
      </div>

      {blockers.length > 0 ? (
        <div
          data-testid="publish-blockers"
          className="rounded-lg border border-rose-700/60 bg-rose-950/30 p-4 text-xs text-rose-200"
        >
          <p className="font-semibold">Complete these items before publishing ACTIVE:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {blockers.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-lg border border-emerald-700/50 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
          All publish checks pass — every print zone has &ge; 300 DPI dimensions and product
          reference photos.
        </div>
      )}

      {isApparel && !hasSizeMeasurements ? (
        <div className="rounded-lg border border-amber-600/50 bg-amber-950/30 px-4 py-2 text-xs text-amber-200">
          Heads up: Size Guide rows are currently blank (non-blocking).
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs">
          <h3 className="font-semibold text-white">Storefront Summary</h3>
          <p className="text-slate-300">
            <strong>{title || 'Untitled Template'}</strong> &bull; {category}
          </p>
          <p className="text-slate-400">Supplier Family: {familyName || '—'}</p>
          <p className="text-slate-400">
            Variants: {variants.length} SKUs ({distinctColors.length} colors &bull;{' '}
            {distinctSizes.join(', ') || 'No sizes'})
          </p>
          {details.bulletHighlights && details.bulletHighlights.length > 0 ? (
            <ul className="list-disc space-y-0.5 pl-4 text-slate-400">
              {details.bulletHighlights.slice(0, 4).map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs">
          <h3 className="font-semibold text-white">Print Zones &amp; Size Guide</h3>
          <ul className="space-y-1 text-slate-300">
            {printZones.map((pz) => {
              const photoCount = pz.referencePhotoIds?.length ?? 0;
              const baseCount = pz.studioBlankBaseIds.length;
              const guideCount = pz.printSpecIds?.length ?? (pz.printSpecId ? 1 : 0);
              return (
                <li key={pz.placement}>
                  <strong>{placementLabel(pz.placement)}</strong>: {pz.widthInches}&times;
                  {pz.heightInches}&Prime; @ {pz.minDpi} DPI ({photoCount + baseCount} photo
                  {photoCount + baseCount === 1 ? '' : 's'}, {guideCount} guide
                  {guideCount === 1 ? '' : 's'})
                </li>
              );
            })}
          </ul>
          <p className="pt-1 text-slate-400">
            Size Guide: {sizeGuide.rows.length} row(s) across {sizeGuide.columns.length} column(s)
            in <code>{sizeGuide.unit}</code>
          </p>
        </div>
      </div>

      {/* Primary Publish / Save Actions */}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4">
        <button
          type="button"
          disabled={saving}
          onClick={() => void onSaveDraft()}
          className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save as Draft'}
        </button>

        <button
          type="button"
          data-testid="publish-template-btn"
          disabled={saving || blockers.length > 0}
          onClick={() => void onPublishActive()}
          className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {status === 'ACTIVE'
            ? 'Save Active Template'
            : 'Publish Cilqe Product Template (ACTIVE)'}
        </button>
      </div>

      {/* Direct Offer & Bundle Stamping once ACTIVE */}
      {templateId && status === 'ACTIVE' ? (
        <section
          data-testid="step5-stamp-panel"
          className="space-y-3 rounded-xl border border-emerald-700/50 bg-emerald-950/20 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-emerald-200">
                Launch with this Template
              </h3>
              <p className="text-xs text-slate-300">
                Pick a target market to fetch live Gelato costs and stamp an Offer or Bundle item.
              </p>
            </div>
            <select
              aria-label="Stamp Target Market"
              value={marketId}
              onChange={(e) => {
                const nextId = e.target.value;
                setMarketId(nextId);
                const next =
                  MARKET_PRESETS.find((m) => m.id === nextId) ?? MARKET_PRESETS[0];
                setOfferTitle(`${title || familyName} (${next.country})`);
              }}
              className="rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            >
              {MARKET_PRESETS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex items-end gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <label className="flex-1 text-xs text-slate-300">
                Offer Title
                <input
                  type="text"
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </label>
              <button
                type="button"
                data-testid="stamp-create-offer-btn"
                disabled={saving}
                onClick={() => void onStampOffer(market.country, market.currency, offerTitle)}
                className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Create Offer &rarr;
              </button>
            </div>

            <div className="flex items-end gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <label className="flex-1 text-xs text-slate-300">
                Bundle Target
                <input
                  type="text"
                  value={bundleTitle}
                  onChange={(e) => {
                    setBundleTitle(e.target.value);
                    setSelectedBundleId('');
                  }}
                  placeholder="New Bundle Title"
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void onStampBundle({
                    country: market.country,
                    currency: market.currency,
                    ...(selectedBundleId
                      ? { bundleId: selectedBundleId }
                      : { newBundleTitle: bundleTitle }),
                  })
                }
                className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:border-emerald-500/60 disabled:opacity-50"
              >
                Add to Bundle &rarr;
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

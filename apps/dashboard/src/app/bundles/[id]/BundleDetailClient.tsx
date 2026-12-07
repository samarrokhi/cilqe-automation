'use client';

import type {
  ArtworkPackageDto,
  BlankCategory,
  CilqeProductTemplateDto,
  MockupAssetDto,
  MockupRenderJobDto,
  PrintProfileDto,
  ProductBundleDto,
  ProductBundleItemDto,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { resolveSwatchHex } from '@/components/ProductFamilyVisual';

export interface BundleDetailClientProps {
  readonly initialBundle: ProductBundleDto;
  readonly templatesById?: Readonly<Record<string, CilqeProductTemplateDto>>;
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

function inferCategory(item: ProductBundleItemDto): BlankCategory {
  const hay = `${item.catalogUid} ${item.familyName}`.toLowerCase();
  if (hay.includes('mug')) return 'mug';
  if (hay.includes('hoodie') || hay.includes('sweatshirt')) return 'hoodie';
  if (hay.includes('poster') || hay.includes('canvas')) return 'poster';
  if (hay.includes('tote')) return 'tote';
  if (hay.includes('phone')) return 'phone-case';
  if (hay.includes('pillow')) return 'pillow';
  return 't-shirt';
}

export function BundleDetailClient({
  initialBundle,
  templatesById = {},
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
  const [bundleRetailDollars, setBundleRetailDollars] = useState<string>(() =>
    initialBundle.pricing
      ? (initialBundle.pricing.bundleRetailPriceCents / 100).toFixed(2)
      : '79.99',
  );
  const [shippingDollars, setShippingDollars] = useState<string>(() =>
    ((initialBundle.pricing?.estimatedShippingCents ?? 600) / 100).toFixed(2),
  );
  const [channelFeePct, setChannelFeePct] = useState<string>(() =>
    ((initialBundle.pricing?.channelFeeBps ?? 290) / 100).toFixed(2),
  );
  const [fixedFeeDollars, setFixedFeeDollars] = useState<string>(() =>
    ((initialBundle.pricing?.fixedChannelFeeCents ?? 30) / 100).toFixed(2),
  );
  const [minMarginPct, setMinMarginPct] = useState<string>(() =>
    ((initialBundle.pricing?.targetMinMarginBps ?? 3500) / 100).toFixed(1),
  );

  const [itemProfiles, setItemProfiles] = useState<Record<string, PrintProfileDto[]>>({});
  const [artworks, setArtworks] = useState<ArtworkPackageDto[]>([]);
  const [itemMockups, setItemMockups] = useState<Record<string, MockupAssetDto[]>>({});
  const [itemCreativeDrafts, setItemCreativeDrafts] = useState<
    Record<
      string,
      {
        artworkPackageId: string;
        printProfileId: string;
        primaryMockupAssetId: string | null;
      }
    >
  >({});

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

  useEffect(() => {
    let active = true;
    async function loadStudio() {
      const [artRes, profilePairs, mockupPairs] = await Promise.all([
        fetch('/api/creative/artwork-packages?limit=50&offset=0', {
          cache: 'no-store',
        }),
        Promise.all(
          bundle.items.map(async (item) => {
            const r = await fetch('/api/creative/print-profiles/resolve', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                targetId: item.id,
                category: inferCategory(item),
                catalogUid: item.catalogUid,
                familyName: item.familyName,
                printPlacementLabel: item.printPlacementLabel ?? null,
                variants: item.variants.map((v) => ({
                  externalProductUid: v.externalProductUid,
                  title: v.title,
                  options: v.options,
                  dimensions: v.dimensions,
                })),
              }),
              cache: 'no-store',
            });
            if (!r.ok) return [item.id, [] as PrintProfileDto[]] as const;
            const d = (await r.json()) as { items?: PrintProfileDto[] };
            return [item.id, d.items ?? []] as const;
          }),
        ),
        Promise.all(
          bundle.items.map(async (item) => {
            const r = await fetch(
              `/api/creative/mockups?bundleItemId=${encodeURIComponent(item.id)}`,
              { cache: 'no-store' },
            );
            if (!r.ok) return [item.id, [] as MockupAssetDto[]] as const;
            const d = (await r.json()) as { items?: MockupAssetDto[] };
            return [item.id, d.items ?? []] as const;
          }),
        ),
      ]);
      if (!active) return;
      if (artRes.ok) {
        const aData = (await artRes.json()) as { items?: ArtworkPackageDto[] };
        setArtworks(aData.items ?? []);
      }
      const pMap: Record<string, PrintProfileDto[]> = {};
      for (const [id, list] of profilePairs) {
        pMap[id] = list;
      }
      setItemProfiles(pMap);
      const mMap: Record<string, MockupAssetDto[]> = {};
      for (const [id, list] of mockupPairs) {
        mMap[id] = list;
      }
      setItemMockups(mMap);
    }
    void loadStudio();
    return () => {
      active = false;
    };
  }, [bundle.items]);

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

  async function handleSaveBundlePricing(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/pricing`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            bundleRetailPriceCents: Math.max(
              1,
              Math.round(Number(bundleRetailDollars) * 100),
            ),
            estimatedShippingCents: Math.max(
              0,
              Math.round(Number(shippingDollars) * 100),
            ),
            channelFeeBps: Math.max(
              0,
              Math.min(5000, Math.round(Number(channelFeePct) * 100)),
            ),
            fixedChannelFeeCents: Math.max(
              0,
              Math.round(Number(fixedFeeDollars) * 100),
            ),
            targetMinMarginBps: Math.max(
              0,
              Math.min(9500, Math.round(Number(minMarginPct) * 100)),
            ),
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductBundleDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to save bundle pricing.');
        return;
      }
      syncBundleState(body);
      setFeedback('Saved bundle retail pricing & recalculated worst-case margin.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateItemMockups(item: ProductBundleItemDto) {
    const category = inferCategory(item);
    const resolvedForItem = itemProfiles[item.id] ?? [];
    const defaultProfile =
      resolvedForItem.find((p) => p.placement === 'default') ?? resolvedForItem[0];
    const draft = itemCreativeDrafts[item.id] ?? {
      artworkPackageId:
        item.creativeBinding?.placements[0]?.artworkPackageId ?? artworks[0]?.id ?? '',
      printProfileId:
        item.creativeBinding?.placements[0]?.printProfileId ?? defaultProfile?.id ?? '',
      primaryMockupAssetId: item.creativeBinding?.primaryMockupAssetId ?? null,
    };
    const activeProfile =
      resolvedForItem.find((p) => p.id === draft.printProfileId) ?? defaultProfile;

    if (!draft.artworkPackageId || !activeProfile) {
      setError('Select an artwork package and print profile for this bundle item.');
      return;
    }

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const colorMap = new Map<
        string,
        { colorHex: string; label: string; colorName: string; colorSlug: string }
      >();
      for (const v of item.variants) {
        const hex = resolveSwatchHex(v.title, v.colorHex);
        const colorName =
          v.options?.GarmentColor ??
          v.options?.Color ??
          v.title.split('/')[0]?.trim() ??
          v.title;
        const colorSlug = colorName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        if (!colorMap.has(hex)) {
          colorMap.set(hex, {
            colorHex: hex,
            label: v.title,
            colorName,
            colorSlug: colorSlug || hex.slice(1).toLowerCase(),
          });
        }
      }

      const linkedTemplate = item.productTemplateId
        ? templatesById[item.productTemplateId]
        : undefined;
      const matchedZone =
        linkedTemplate?.printZones.find((pz) => pz.placement === activeProfile.placement) ??
        linkedTemplate?.printZones[0];
      const guidedPhotoIds = [
        ...new Set([
          ...(matchedZone?.referencePhotoIds ?? []),
          ...(linkedTemplate?.referencePhotoIds ?? []),
        ]),
      ];
      const guidedSpecIds = [
        ...new Set([
          ...(matchedZone?.printSpecIds ?? []),
          ...(matchedZone?.printSpecId ? [matchedZone.printSpecId] : []),
          ...(linkedTemplate?.printSpecIds ?? []),
        ]),
      ];

      const res = await fetch('/api/creative/mockup-jobs', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': `bundle-item-${item.id}-${Date.now()}`,
        },
        body: JSON.stringify({
          targetType: 'BUNDLE_ITEM',
          targetId: item.id,
          category,
          blankFamilyKey: item.externalFamilyKey,
          artworkPackageId: draft.artworkPackageId,
          printProfileId: activeProfile.id,
          printProfile: activeProfile,
          placement: activeProfile.placement,
          ...(guidedPhotoIds.length > 0
            ? {
                referencePhotoIds: guidedPhotoIds.slice(0, 12),
                printSpecIds: guidedSpecIds.slice(0, 8),
                placementNotes: matchedZone?.placementNotes ?? null,
                useGuidedAi: true,
              }
            : {}),
          colors: [...colorMap.values()].slice(0, 12),
        }),
      });
      const job = (await res.json().catch(() => ({}))) as MockupRenderJobDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(job.message ?? 'Failed to render bundle item mockups.');
        return;
      }

      const mRes = await fetch(
        `/api/creative/mockups?bundleItemId=${encodeURIComponent(item.id)}`,
        { cache: 'no-store' },
      );
      if (mRes.ok) {
        const mData = (await mRes.json()) as { items?: MockupAssetDto[] };
        const list = mData.items ?? [];
        setItemMockups((prev) => ({ ...prev, [item.id]: list }));
        if (list[0]) {
          setItemCreativeDrafts((prev) => ({
            ...prev,
            [item.id]: { ...draft, primaryMockupAssetId: list[0]!.id },
          }));
        }
      }
      setFeedback(`Rendered studio mockups for "${item.label}".`);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveItemCreative(item: ProductBundleItemDto) {
    const resolvedForItem = itemProfiles[item.id] ?? [];
    const defaultProfile =
      resolvedForItem.find((p) => p.placement === 'default') ?? resolvedForItem[0];
    const draft = itemCreativeDrafts[item.id] ?? {
      artworkPackageId:
        item.creativeBinding?.placements[0]?.artworkPackageId ?? artworks[0]?.id ?? '',
      printProfileId:
        item.creativeBinding?.placements[0]?.printProfileId ?? defaultProfile?.id ?? '',
      primaryMockupAssetId:
        item.creativeBinding?.primaryMockupAssetId ??
        itemMockups[item.id]?.[0]?.id ??
        null,
    };
    const activeProfile =
      resolvedForItem.find((p) => p.id === draft.printProfileId) ?? defaultProfile;

    const artwork = artworks.find((a) => a.id === draft.artworkPackageId);
    if (!artwork || !activeProfile) {
      setError('Select an artwork package and print profile first.');
      return;
    }

    const mockupIds = (itemMockups[item.id] ?? []).map((m) => m.id);
    const chosenPrimary =
      draft.primaryMockupAssetId && mockupIds.includes(draft.primaryMockupAssetId)
        ? draft.primaryMockupAssetId
        : (mockupIds[0] ?? null);

    const nextPlacement = {
      placement: activeProfile.placement,
      printProfileId: activeProfile.id,
      artworkPackageId: artwork.id,
      artworkContentHash: artwork.contentHash,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
    };
    const mergedPlacements = [
      ...(item.creativeBinding?.placements ?? []).filter(
        (p) => p.placement !== activeProfile.placement,
      ),
      nextPlacement,
    ];

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/items/${encodeURIComponent(item.id)}/creative`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            placements: mergedPlacements,
            mockupAssetIds: mockupIds,
            primaryMockupAssetId: chosenPrimary,
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductBundleDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to save item creative binding.');
        return;
      }
      syncBundleState(body);
      setFeedback(`Saved creative binding for "${item.label}".`);
    } finally {
      setBusy(false);
    }
  }

  async function handleTransitionStatus(nextStatus: 'DRAFT' | 'READY_FOR_REVIEW') {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/status`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductBundleDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Cannot update bundle status.');
        return;
      }
      syncBundleState(body);
      setFeedback(
        body.status === 'READY_FOR_REVIEW'
          ? 'Bundle marked READY_FOR_REVIEW for Stage 3 HITL.'
          : 'Bundle returned to DRAFT.',
      );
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
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-white">{bundle.title}</h1>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                bundle.status === 'READY_FOR_REVIEW'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              {bundle.status}
            </span>
          </div>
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
                className="rounded-md border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:border-emerald-500/60 disabled:opacity-50"
              >
                Refresh Prices
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void handleTransitionStatus(
                    bundle.status === 'READY_FOR_REVIEW' ? 'DRAFT' : 'READY_FOR_REVIEW',
                  )
                }
                className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {bundle.status === 'READY_FOR_REVIEW'
                  ? 'Return to Draft'
                  : 'Mark Ready for Review'}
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

      {/* Bundle Retail Pricing & Worst-Case Margin */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Bundle Retail Pricing &amp; Worst-Case Margin (INV-MERCH-02)
          </h2>
          {bundle.marginSummary ? (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                bundle.marginSummary.meetsFloor
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              Worst-Case Margin:{' '}
              {(bundle.marginSummary.worstCaseGrossMarginBps / 100).toFixed(1)}% (Profit:{' '}
              {formatMoney(bundle.marginSummary.worstCaseNetProfitCents, bundle.currency)})
            </span>
          ) : null}
        </div>

        <form onSubmit={(e) => void handleSaveBundlePricing(e)} className="mt-4 grid gap-3 sm:grid-cols-5">
          <label className="text-xs text-slate-400">
            Bundle Retail ({bundle.currency})
            <input
              type="number"
              step="0.01"
              min="0.01"
              disabled={!canOperate}
              value={bundleRetailDollars}
              onChange={(e) => setBundleRetailDollars(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-400">
            Est. Shipping ({bundle.currency})
            <input
              type="number"
              step="0.01"
              min="0"
              disabled={!canOperate}
              value={shippingDollars}
              onChange={(e) => setShippingDollars(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-400">
            Channel Fee (%)
            <input
              type="number"
              step="0.01"
              min="0"
              disabled={!canOperate}
              value={channelFeePct}
              onChange={(e) => setChannelFeePct(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            />
          </label>
          <label className="text-xs text-slate-400">
            Fixed Fee ({bundle.currency}) &amp; Floor (%)
            <div className="mt-1 flex gap-2">
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={!canOperate}
                value={fixedFeeDollars}
                onChange={(e) => setFixedFeeDollars(e.target.value)}
                className="w-1/2 rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              />
              <input
                type="number"
                step="0.5"
                min="0"
                max="95"
                disabled={!canOperate}
                value={minMarginPct}
                onChange={(e) => setMinMarginPct(e.target.value)}
                className="w-1/2 rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              />
            </div>
          </label>
          <div className="flex items-end">
            {canOperate ? (
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                Save Bundle Pricing
              </button>
            ) : null}
          </div>
        </form>
      </section>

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
            const resolvedProfiles = itemProfiles[item.id] ?? [];
            const creativeDraft = itemCreativeDrafts[item.id] ?? {
              artworkPackageId:
                item.creativeBinding?.placements[0]?.artworkPackageId ??
                artworks[0]?.id ??
                '',
              printProfileId:
                item.creativeBinding?.placements[0]?.printProfileId ??
                resolvedProfiles[0]?.id ??
                '',
              primaryMockupAssetId:
                item.creativeBinding?.primaryMockupAssetId ??
                itemMockups[item.id]?.[0]?.id ??
                null,
            };
            const activeItemProfile =
              resolvedProfiles.find((p) => p.id === creativeDraft.printProfileId) ??
              resolvedProfiles[0] ??
              null;
            const mockups = itemMockups[item.id] ?? [];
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
                    <h2 className="mt-1 flex flex-wrap items-center gap-2 text-base font-semibold text-white">
                      <span>{item.label}</span>
                      {item.productTemplateId ? (
                        <Link
                          href={`/product-templates/${encodeURIComponent(item.productTemplateId)}`}
                          data-testid={`bundle-item-template-badge-${idx}`}
                          className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300 hover:border-sky-400 hover:text-sky-200"
                        >
                          From Template ↗
                        </Link>
                      ) : null}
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
                      Configure Another Variant Set &rarr;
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
                  <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap items-end gap-3">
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

                    <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                      <p className="text-xs font-semibold text-slate-300">
                        Item Artwork &amp; Mockups
                      </p>
                      <div className="mt-2 grid gap-3 sm:grid-cols-4">
                        <select
                          value={creativeDraft.artworkPackageId}
                          onChange={(e) =>
                            setItemCreativeDrafts((prev) => ({
                              ...prev,
                              [item.id]: {
                                ...creativeDraft,
                                artworkPackageId: e.target.value,
                              },
                            }))
                          }
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                        >
                          <option value="">Select artwork...</option>
                          {artworks.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.title}
                            </option>
                          ))}
                        </select>
                        <select
                          value={creativeDraft.printProfileId}
                          onChange={(e) =>
                            setItemCreativeDrafts((prev) => ({
                              ...prev,
                              [item.id]: {
                                ...creativeDraft,
                                printProfileId: e.target.value,
                              },
                            }))
                          }
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                        >
                          <option value="">Select print profile...</option>
                          {resolvedProfiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleGenerateItemMockups(item)}
                          className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                        >
                          Generate Mockups
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveItemCreative(item)}
                          className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          Save Item Creative
                        </button>
                      </div>
                      {activeItemProfile ? (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              activeItemProfile.source === 'DYNAMIC_VARIANT'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {activeItemProfile.source === 'DYNAMIC_VARIANT'
                              ? 'Derived from Gelato Variant'
                              : 'Category Fallback'}
                          </span>
                          <span>
                            {Math.ceil(activeItemProfile.widthInches * activeItemProfile.minDpi)} &times;{' '}
                            {Math.ceil(activeItemProfile.heightInches * activeItemProfile.minDpi)} px
                            @ {activeItemProfile.minDpi} DPI
                          </span>
                          {activeItemProfile.derivationNote ? (
                            <span className="text-slate-500">
                              &bull; {activeItemProfile.derivationNote}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      {mockups.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {mockups.map((m) => (
                            <img
                              key={m.id}
                              src={`/api/creative/mockups/${encodeURIComponent(m.id)}/image`}
                              alt={m.colorHex}
                              className="h-16 w-16 rounded border border-slate-700 object-contain"
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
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

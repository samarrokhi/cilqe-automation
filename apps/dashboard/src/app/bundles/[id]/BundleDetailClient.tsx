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
import { MockupLightbox, type LightboxMockupItem } from '@/components/MockupLightbox';
import { resolveSwatchHex } from '@/components/ProductFamilyVisual';
import { classifyTextileAppearanceClient } from '@/app/product-templates/wizard/wizard-helpers';
import { formatPublishingEligibilityBadge } from '@/lib/print-spec-ui-helpers';
import {
  computeLiveBundleMarginSummary,
  computeMinRetailCentsForMarginFloor,
  extractVariantDisplay,
  formatFriendlyErrorMessage,
  formatMoney,
  roundUpToCharmPriceCents,
  slugifyFilename,
} from '@/lib/merchandising-ui-helpers';

export interface BundleDetailClientProps {
  readonly initialBundle: ProductBundleDto;
  readonly templatesById?: Readonly<Record<string, CilqeProductTemplateDto>>;
  readonly userRoles: readonly Role[];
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
  const [deletingMockupId, setDeletingMockupId] = useState<string | null>(null);
  const [confirmDeleteMockupId, setConfirmDeleteMockupId] = useState<string | null>(null);
  const [deleteBundleModalOpen, setDeleteBundleModalOpen] = useState(false);
  const [lightboxTarget, setLightboxTarget] = useState<{
    itemId: string;
    index: number;
  } | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  function notifySuccess(msg: string) {
    setError(null);
    setFeedback(msg);
    setToast({ kind: 'success', message: msg });
  }

  function notifyError(msg: string) {
    const clean = formatFriendlyErrorMessage(msg);
    setFeedback(null);
    setError(clean);
    setToast({ kind: 'error', message: clean });
  }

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

  const bundleEligibility = bundle.publishingEligibility ?? 'LIVE_READY';
  const bundleEligibilityWarnings = bundle.unverifiedPrintSpecWarnings ?? [];
  const bundleEligibilityBadge = formatPublishingEligibilityBadge(bundleEligibility);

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

  const draftBundlePricing = useMemo(
    () => ({
      bundleRetailPriceCents: Math.max(0, Math.round(Number(bundleRetailDollars || '0') * 100)),
      estimatedShippingCents: Math.max(0, Math.round(Number(shippingDollars || '0') * 100)),
      channelFeeBps: Math.max(0, Math.min(5000, Math.round(Number(channelFeePct || '0') * 100))),
      fixedChannelFeeCents: Math.max(0, Math.round(Number(fixedFeeDollars || '0') * 100)),
      targetMinMarginBps: Math.max(0, Math.min(9500, Math.round(Number(minMarginPct || '0') * 100))),
    }),
    [bundleRetailDollars, shippingDollars, channelFeePct, fixedFeeDollars, minMarginPct],
  );

  const liveBundleMargin = useMemo(
    () => computeLiveBundleMarginSummary(bundle.items, draftBundlePricing, bundle.currency),
    [bundle.items, draftBundlePricing, bundle.currency],
  );

  const bundleFloorCents = useMemo(() => {
    if (!combinedCostRange) return null;
    return computeMinRetailCentsForMarginFloor({
      unitCostCents: combinedCostRange.maxSum,
      estimatedShippingCents: draftBundlePricing.estimatedShippingCents,
      channelFeeBps: draftBundlePricing.channelFeeBps,
      fixedChannelFeeCents: draftBundlePricing.fixedChannelFeeCents,
      targetMinMarginBps: draftBundlePricing.targetMinMarginBps,
    });
  }, [combinedCostRange, draftBundlePricing]);

  const bundleCharmCents = useMemo(
    () => (bundleFloorCents !== null ? roundUpToCharmPriceCents(bundleFloorCents) : null),
    [bundleFloorCents],
  );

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
        notifyError(body.message ?? 'Failed to save bundle pricing.');
        return;
      }
      syncBundleState(body);
      notifySuccess('Saved bundle retail pricing & recalculated worst-case margin.');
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
        {
          colorHex: string;
          label: string;
          colorName: string;
          colorSlug: string;
          textilePattern: ReturnType<typeof classifyTextileAppearanceClient>['textilePattern'];
          patternSubtype?: NonNullable<
            ReturnType<typeof classifyTextileAppearanceClient>['patternSubtype']
          >;
          contrastSpec?: NonNullable<
            ReturnType<typeof classifyTextileAppearanceClient>['contrastSpec']
          >;
        }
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
        const key = colorSlug || hex.toLowerCase();
        if (!colorMap.has(key)) {
          const classified = classifyTextileAppearanceClient({
            category,
            colorName,
            fabricType: item.fabricSummary ?? null,
            familyName: item.familyName,
            familyAttributes: item.familyAttributes,
          });
          colorMap.set(key, {
            colorHex: classified.contrastSpec?.bodyHex ?? hex,
            label: v.title,
            colorName,
            colorSlug: colorSlug || hex.slice(1).toLowerCase(),
            textilePattern: classified.textilePattern,
            ...(classified.patternSubtype ? { patternSubtype: classified.patternSubtype } : {}),
            ...(classified.contrastSpec ? { contrastSpec: classified.contrastSpec } : {}),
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
                ...(matchedZone?.specProvenance
                  ? { specProvenance: matchedZone.specProvenance }
                  : {}),
                ...(matchedZone?.visualCalibration
                  ? { visualCalibration: matchedZone.visualCalibration }
                  : {}),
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
        notifyError(body.message ?? 'Failed to save item creative binding.');
        return;
      }
      syncBundleState(body);
      notifySuccess(`Saved creative binding for "${item.label}".`);
    } finally {
      setBusy(false);
    }
  }

  async function handleSetBundleItemPrimaryMockup(item: ProductBundleItemDto, mockupId: string) {
    const resolvedForItem = itemProfiles[item.id] ?? [];
    const defaultProfile =
      resolvedForItem.find((p) => p.placement === 'default') ?? resolvedForItem[0];
    const currentDraft = itemCreativeDrafts[item.id] ?? {
      artworkPackageId:
        item.creativeBinding?.placements[0]?.artworkPackageId ?? artworks[0]?.id ?? '',
      printProfileId:
        item.creativeBinding?.placements[0]?.printProfileId ?? defaultProfile?.id ?? '',
      primaryMockupAssetId: item.creativeBinding?.primaryMockupAssetId ?? null,
    };

    setItemCreativeDrafts((prev) => ({
      ...prev,
      [item.id]: { ...currentDraft, primaryMockupAssetId: mockupId },
    }));

    if (item.creativeBinding) {
      const mockupIds = (itemMockups[item.id] ?? []).map((m) => m.id);
      const res = await fetch(
        `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/items/${encodeURIComponent(item.id)}/creative`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            placements: item.creativeBinding.placements,
            mockupAssetIds: mockupIds.length > 0 ? mockupIds : item.creativeBinding.mockupAssetIds,
            primaryMockupAssetId: mockupId,
          }),
        },
      );
      if (res.ok) {
        syncBundleState((await res.json()) as ProductBundleDto);
        notifySuccess(`Updated primary mockup for "${item.label}".`);
      }
    } else {
      setToast({
        kind: 'success',
        message: `Selected primary mockup for "${item.label}". Click "Save Item Creative" to persist.`,
      });
    }
  }

  async function handleDeleteBundleItemMockup(item: ProductBundleItemDto, mockupId: string) {
    setDeletingMockupId(mockupId);
    try {
      const res = await fetch(
        `/api/creative/mockups/${encodeURIComponent(mockupId)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        notifyError('Failed to delete mockup.');
        return;
      }

      const prevList = itemMockups[item.id] ?? [];
      const nextList = prevList.filter((m) => m.id !== mockupId);
      setItemMockups((prev) => ({ ...prev, [item.id]: nextList }));
      setConfirmDeleteMockupId(null);

      const currentPrimary =
        itemCreativeDrafts[item.id]?.primaryMockupAssetId ??
        item.creativeBinding?.primaryMockupAssetId ??
        null;
      const nextPrimary = currentPrimary === mockupId ? (nextList[0]?.id ?? null) : currentPrimary;

      if (currentPrimary === mockupId) {
        const resolvedForItem = itemProfiles[item.id] ?? [];
        const defaultProfile =
          resolvedForItem.find((p) => p.placement === 'default') ?? resolvedForItem[0];
        const baseDraft = itemCreativeDrafts[item.id] ?? {
          artworkPackageId:
            item.creativeBinding?.placements[0]?.artworkPackageId ?? artworks[0]?.id ?? '',
          printProfileId:
            item.creativeBinding?.placements[0]?.printProfileId ?? defaultProfile?.id ?? '',
          primaryMockupAssetId: null,
        };
        setItemCreativeDrafts((prev) => ({
          ...prev,
          [item.id]: { ...baseDraft, primaryMockupAssetId: nextPrimary },
        }));
      }

      if (lightboxTarget?.itemId === item.id) {
        if (nextList.length === 0) {
          setLightboxTarget(null);
        } else if (lightboxTarget.index >= nextList.length) {
          setLightboxTarget({ itemId: item.id, index: nextList.length - 1 });
        }
      }

      if (
        item.creativeBinding &&
        (item.creativeBinding.mockupAssetIds.includes(mockupId) ||
          item.creativeBinding.primaryMockupAssetId === mockupId)
      ) {
        await fetch(
          `/api/merchandising/bundles/${encodeURIComponent(bundle.id)}/items/${encodeURIComponent(item.id)}/creative`,
          {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              placements: item.creativeBinding.placements,
              mockupAssetIds: nextList.map((m) => m.id),
              primaryMockupAssetId: nextPrimary,
            }),
          },
        )
          .then(async (syncRes) => {
            if (syncRes.ok) {
              syncBundleState((await syncRes.json()) as ProductBundleDto);
            }
          })
          .catch(() => null);
      }

      notifySuccess('Deleted bundle mockup.');
    } finally {
      setDeletingMockupId(null);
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
        notifyError(body.message ?? 'Cannot update bundle status.');
        return;
      }
      syncBundleState(body);
      notifySuccess(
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
              data-testid="bundle-status-badge"
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                bundle.status === 'READY_FOR_REVIEW'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              {bundle.status}
            </span>
            <span
              data-testid="bundle-publishing-eligibility-badge"
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${bundleEligibilityBadge.className}`}
            >
              {bundleEligibilityBadge.label}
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
                onClick={() => setDeleteBundleModalOpen(true)}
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

      {bundleEligibility !== 'LIVE_READY' ||
      bundleEligibilityWarnings.length > 0 ||
      bundle.adminSpecOverride ? (
        <div
          data-testid="bundle-eligibility-banner"
          className={`space-y-1.5 rounded-lg border px-4 py-3 text-xs ${
            bundleEligibility === 'BLOCKED'
              ? 'border-rose-700/60 bg-rose-950/35 text-rose-200'
              : bundleEligibility === 'SAMPLE_ONLY'
                ? 'border-amber-700/60 bg-amber-950/35 text-amber-200'
                : 'border-sky-700/50 bg-sky-950/25 text-sky-200'
          }`}
        >
          <p className="font-semibold">
            Bundle Publishing Gate: {bundleEligibilityBadge.label}
            {bundleEligibility === 'BLOCKED'
              ? ' — Contains an unverified TIER_3_STRUCTURAL item; READY_FOR_REVIEW transitions are blocked.'
              : bundleEligibility === 'SAMPLE_ONLY'
                ? ' — Restricted to dry-run / sample orders until TIER_2_GEOMETRY items are verified.'
                : ''}
          </p>
          {bundleEligibilityWarnings.length > 0 ? (
            <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
              {bundleEligibilityWarnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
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
          <div>
            <h2 className="text-sm font-semibold text-white">
              Bundle Retail Pricing &amp; Worst-Case Margin
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Margin is checked against the highest-cost variant combination across all items.
            </p>
          </div>
          {bundle.marginSummary ? (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                bundle.marginSummary.meetsFloor
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              Saved Worst-Case:{' '}
              {(bundle.marginSummary.worstCaseGrossMarginBps / 100).toFixed(1)}% (Profit:{' '}
              {formatMoney(bundle.marginSummary.worstCaseNetProfitCents, bundle.currency)})
            </span>
          ) : null}
        </div>

        {liveBundleMargin ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-200">Live Worst-Case Preview:</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  liveBundleMargin.meetsFloor
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {(liveBundleMargin.worstCaseGrossMarginBps / 100).toFixed(1)}%
              </span>
              <span className="text-slate-400">
                {liveBundleMargin.meetsFloor
                  ? `Meets ${(liveBundleMargin.targetMinMarginBps / 100).toFixed(1)}% floor`
                  : `Below ${(liveBundleMargin.targetMinMarginBps / 100).toFixed(1)}% floor`}
              </span>
            </div>
            <span className="text-slate-300">
              Worst-case profit:{' '}
              <strong
                className={
                  liveBundleMargin.worstCaseNetProfitCents >= 0
                    ? 'text-emerald-300'
                    : 'text-rose-300'
                }
              >
                {formatMoney(liveBundleMargin.worstCaseNetProfitCents, bundle.currency)}
              </strong>{' '}
              (Max cost: {formatMoney(liveBundleMargin.worstCaseUnitCostCents, bundle.currency)})
            </span>
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSaveBundlePricing(e)} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs text-slate-300">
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
            <label className="text-xs text-slate-300">
              Target Margin Floor (%)
              <input
                type="number"
                step="0.5"
                min="0"
                max="95"
                disabled={!canOperate}
                value={minMarginPct}
                onChange={(e) => setMinMarginPct(e.target.value)}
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
              Fixed Fee ({bundle.currency})
              <input
                type="number"
                step="0.01"
                min="0"
                disabled={!canOperate}
                value={fixedFeeDollars}
                onChange={(e) => setFixedFeeDollars(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {canOperate && bundleFloorCents !== null && bundleCharmCents !== null ? (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-slate-400">Quick Auto-Price:</span>
                <button
                  type="button"
                  onClick={() => setBundleRetailDollars((bundleFloorCents / 100).toFixed(2))}
                  className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-200 hover:border-emerald-500"
                >
                  Set to Floor ({formatMoney(bundleFloorCents, bundle.currency)})
                </button>
                <button
                  type="button"
                  onClick={() => setBundleRetailDollars((bundleCharmCents / 100).toFixed(2))}
                  className="rounded-md border border-emerald-700/70 bg-emerald-950/40 px-2.5 py-1 font-medium text-emerald-300 hover:border-emerald-500"
                >
                  Charm .99 ({formatMoney(bundleCharmCents, bundle.currency)})
                </button>
              </div>
            ) : (
              <div />
            )}
            {canOperate ? (
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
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
                      {(item.publishingEligibility ?? 'LIVE_READY') !== 'LIVE_READY' ? (
                        <span
                          data-testid={`bundle-item-eligibility-badge-${idx}`}
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            formatPublishingEligibilityBadge(
                              item.publishingEligibility ?? 'LIVE_READY',
                            ).className
                          }`}
                        >
                          {
                            formatPublishingEligibilityBadge(
                              item.publishingEligibility ?? 'LIVE_READY',
                            ).label
                          }
                        </span>
                      ) : null}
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
                    </div>
                  </div>
                ) : null}

                {mockups.length > 0 ? (
                  <div className="mt-4 space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-300">
                        Generated Item Mockups ({mockups.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setLightboxTarget({ itemId: item.id, index: 0 })}
                        className="text-xs font-medium text-sky-300 hover:underline"
                      >
                        Inspect Full Size ({mockups.length}) &rarr;
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      {mockups.map((m, mIdx) => {
                        const isPrimary = creativeDraft.primaryMockupAssetId === m.id;
                        const matchedColor = item.variants.find(
                          (v) =>
                            resolveSwatchHex(v.title, v.colorHex).toLowerCase() ===
                            m.colorHex.toLowerCase(),
                        );
                        const colorName = matchedColor
                          ? extractVariantDisplay(matchedColor).colorName
                          : m.colorHex;
                        const ext = m.mimeType.replace('image/', '') || 'webp';
                        const downloadName = `${slugifyFilename(item.label)}-${slugifyFilename(colorName)}-${m.view}.${ext}`;
                        const imgUrl = `/api/creative/mockups/${encodeURIComponent(m.id)}/image`;

                        return (
                          <div
                            key={m.id}
                            className={`group flex flex-col justify-between rounded-lg border p-2.5 ${
                              isPrimary
                                ? 'border-emerald-500 bg-emerald-950/20'
                                : 'border-slate-800 bg-slate-900/70'
                            }`}
                          >
                            <div className="relative aspect-square overflow-hidden rounded border border-slate-800 bg-slate-100">
                              <button
                                type="button"
                                data-testid="bundle-mockup-open-lightbox-btn"
                                aria-label={`View full size ${colorName} mockup for ${item.label}`}
                                onClick={() => setLightboxTarget({ itemId: item.id, index: mIdx })}
                                className="relative block h-full w-full cursor-zoom-in"
                              >
                                <img
                                  src={imgUrl}
                                  alt={`${item.label} ${colorName}`}
                                  className="h-full w-full object-contain transition duration-200 group-hover:scale-[1.03]"
                                />
                                <span className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-max rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-semibold text-white opacity-0 shadow backdrop-blur transition group-hover:opacity-100">
                                  ⤢ View Full Size
                                </span>
                              </button>
                              {isPrimary ? (
                                <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                                  Primary ★
                                </span>
                              ) : null}
                              <span className="pointer-events-none absolute right-1.5 top-1.5 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[9px] text-slate-200">
                                {m.widthPx}&times;{m.heightPx}
                              </span>
                            </div>

                            <div className="mt-2 space-y-1.5 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex min-w-0 items-center gap-1.5 text-slate-200">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-500"
                                    style={{ backgroundColor: m.colorHex }}
                                  />
                                  <span className="truncate">
                                    {m.kind === 'AI_LIFESTYLE'
                                      ? `${m.scenePreset} · ${colorName}`
                                      : colorName}
                                  </span>
                                </span>
                                <span className="uppercase text-slate-400">{m.view}</span>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5">
                                  {canOperate ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleSetBundleItemPrimaryMockup(item, m.id)}
                                      className={`rounded px-2 py-0.5 font-medium ${
                                        isPrimary
                                          ? 'bg-emerald-600 text-white'
                                          : 'border border-slate-700 text-slate-300 hover:border-emerald-500'
                                      }`}
                                    >
                                      {isPrimary ? 'Primary' : 'Set Primary'}
                                    </button>
                                  ) : null}
                                  <a
                                    href={imgUrl}
                                    download={downloadName}
                                    className="rounded border border-slate-700 px-1.5 py-0.5 text-sky-300 hover:border-sky-500"
                                  >
                                    Download
                                  </a>
                                </div>
                                {canOperate ? (
                                  confirmDeleteMockupId === m.id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={deletingMockupId === m.id}
                                        onClick={() => void handleDeleteBundleItemMockup(item, m.id)}
                                        className="rounded bg-rose-600 px-1.5 py-0.5 font-semibold text-white"
                                      >
                                        {deletingMockupId === m.id ? '...' : 'Confirm'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteMockupId(null)}
                                        className="rounded border border-slate-700 px-1.5 py-0.5 text-slate-300"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteMockupId(m.id)}
                                      className="rounded px-1.5 py-0.5 text-rose-300 hover:bg-rose-950/40"
                                    >
                                      Delete
                                    </button>
                                  )
                                ) : null}
                              </div>
                            </div>
                          </div>
                        );
                      })}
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

      {/* Bundle Item Full-Size Mockup Lightbox */}
      {(() => {
        const activeBundleItem = lightboxTarget
          ? bundle.items.find((it) => it.id === lightboxTarget.itemId) ?? null
          : null;
        const activeList = activeBundleItem ? (itemMockups[activeBundleItem.id] ?? []) : [];
        const primaryIdForItem = activeBundleItem
          ? (itemCreativeDrafts[activeBundleItem.id]?.primaryMockupAssetId ??
            activeBundleItem.creativeBinding?.primaryMockupAssetId ??
            null)
          : null;
        const lightboxItems: LightboxMockupItem[] = activeBundleItem
          ? activeList.map((m) => {
              const matchedVar = activeBundleItem.variants.find(
                (v) =>
                  resolveSwatchHex(v.title, v.colorHex).toLowerCase() ===
                  m.colorHex.toLowerCase(),
              );
              const colorName = matchedVar
                ? extractVariantDisplay(matchedVar).colorName
                : m.colorHex;
              const ext = m.mimeType.replace('image/', '') || 'webp';
              return {
                id: m.id,
                imageUrl: `/api/creative/mockups/${encodeURIComponent(m.id)}/image`,
                title:
                  m.kind === 'AI_LIFESTYLE'
                    ? `${m.scenePreset ?? 'AI'} · ${colorName}`
                    : `${colorName} · ${m.view.toUpperCase()}`,
                subtitle: `${bundle.title} — ${activeBundleItem.label}`,
                kind: m.kind,
                scenePreset: m.scenePreset,
                colorHex: m.colorHex,
                colorName,
                view: m.view,
                widthPx: m.widthPx,
                heightPx: m.heightPx,
                mimeType: m.mimeType,
                createdAt: m.createdAt,
                isPrimary: primaryIdForItem === m.id,
                downloadFilename: `${slugifyFilename(activeBundleItem.label)}-${slugifyFilename(colorName)}-${m.view}.${ext}`,
              };
            })
          : [];

        return (
          <MockupLightbox
            items={lightboxItems}
            activeIndex={lightboxTarget ? lightboxTarget.index : null}
            canOperate={canOperate}
            deletingId={deletingMockupId}
            onClose={() => setLightboxTarget(null)}
            onNavigate={(nextIdx) =>
              setLightboxTarget((prev) => (prev ? { ...prev, index: nextIdx } : null))
            }
            {...(activeBundleItem
              ? {
                  onSetPrimary: (id: string) =>
                    void handleSetBundleItemPrimaryMockup(activeBundleItem, id),
                  onDelete: (id: string) =>
                    handleDeleteBundleItemMockup(activeBundleItem, id),
                }
              : {})}
          />
        );
      })()}

      {/* Delete Bundle Confirmation Modal */}
      {deleteBundleModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete bundle"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">Delete Product Bundle?</h3>
            <p className="text-xs text-slate-300">
              This will permanently remove <strong>{bundle.title}</strong> ({bundle.items.length}{' '}
              item(s)) and its configuration.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteBundleModalOpen(false)}
                className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteBundle()}
                className="rounded-md bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {busy ? 'Deleting...' : 'Confirm Delete Bundle'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Floating Toast Notification */}
      {toast ? (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-40 flex max-w-sm items-center gap-3 rounded-lg border px-4 py-3 text-xs shadow-2xl backdrop-blur ${
            toast.kind === 'success'
              ? 'border-emerald-600 bg-emerald-950/90 text-emerald-100'
              : 'border-rose-600 bg-rose-950/90 text-rose-100'
          }`}
        >
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="text-slate-300 hover:text-white"
          >
            ✕
          </button>
        </div>
      ) : null}
    </div>
  );
}

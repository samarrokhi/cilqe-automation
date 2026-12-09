'use client';

import type {
  ArtworkPackageDto,
  BlankCategory,
  BlankFamilyReadinessItemDto,
  BlankFamilyReadinessResponseDto,
  CilqeProductTemplateDto,
  MockupAssetDto,
  MockupRenderJobDto,
  MockupScenePreset,
  OfferPricingStrategy,
  PrintProfileDto,
  ProductOfferDto,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { resolveSwatchHex } from '@/components/ProductFamilyVisual';

export interface OfferDetailClientProps {
  readonly initialOffer: ProductOfferDto;
  readonly initialTemplate?: CilqeProductTemplateDto | null;
  readonly userRoles: readonly Role[];
}

const AI_PRESETS: ReadonlyArray<{ id: MockupScenePreset; label: string }> = [
  { id: 'minimal-studio-model', label: 'Minimal Studio' },
  { id: 'cafe-tabletop', label: 'Cafe Tabletop' },
  { id: 'gallery-wall-frame', label: 'Gallery Wall' },
  { id: 'urban-streetwear', label: 'Urban Streetwear' },
];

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

function inferCategoryFromOffer(offer: ProductOfferDto): BlankCategory {
  const hay = `${offer.catalogUid} ${offer.familyName}`.toLowerCase();
  if (hay.includes('mug')) return 'mug';
  if (hay.includes('hoodie') || hay.includes('sweatshirt')) return 'hoodie';
  if (hay.includes('poster') || hay.includes('canvas')) return 'poster';
  if (hay.includes('tote')) return 'tote';
  if (hay.includes('phone')) return 'phone-case';
  if (hay.includes('pillow')) return 'pillow';
  return 't-shirt';
}

export function OfferDetailClient({
  initialOffer,
  initialTemplate = null,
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

  // Stage 2 Pricing state
  const [strategy, setStrategy] = useState<OfferPricingStrategy>(
    initialOffer.pricing?.strategy ?? 'UNIFORM',
  );
  const [uniformDollars, setUniformDollars] = useState<string>(() =>
    initialOffer.pricing?.uniformRetailPriceCents
      ? (initialOffer.pricing.uniformRetailPriceCents / 100).toFixed(2)
      : '34.99',
  );
  const [variantDollars, setVariantDollars] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const v of initialOffer.variants) {
      const existing = initialOffer.pricing?.variantRetailPrices[v.externalProductUid];
      out[v.externalProductUid] = existing
        ? (existing / 100).toFixed(2)
        : ((v.unitCostCents * 2.5 + 500) / 100).toFixed(2);
    }
    return out;
  });
  const [shippingDollars, setShippingDollars] = useState<string>(() =>
    ((initialOffer.pricing?.estimatedShippingCents ?? 400) / 100).toFixed(2),
  );
  const [channelFeePct, setChannelFeePct] = useState<string>(() =>
    ((initialOffer.pricing?.channelFeeBps ?? 290) / 100).toFixed(2),
  );
  const [fixedFeeDollars, setFixedFeeDollars] = useState<string>(() =>
    ((initialOffer.pricing?.fixedChannelFeeCents ?? 30) / 100).toFixed(2),
  );
  const [minMarginPct, setMinMarginPct] = useState<string>(() =>
    ((initialOffer.pricing?.targetMinMarginBps ?? 3500) / 100).toFixed(1),
  );

  // Stage 2 Creative & Mockups state
  const [profiles, setProfiles] = useState<PrintProfileDto[]>([]);
  const [artworks, setArtworks] = useState<ArtworkPackageDto[]>([]);
  const [mockups, setMockups] = useState<MockupAssetDto[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    initialOffer.creativeBinding?.placements[0]?.printProfileId ?? '',
  );
  const [selectedArtworkId, setSelectedArtworkId] = useState<string>(
    initialOffer.creativeBinding?.placements[0]?.artworkPackageId ?? '',
  );
  const [xOffsetPx, setXOffsetPx] = useState<number>(
    initialOffer.creativeBinding?.placements[0]?.xOffsetPx ?? 0,
  );
  const [yOffsetPx, setYOffsetPx] = useState<number>(
    initialOffer.creativeBinding?.placements[0]?.yOffsetPx ?? 0,
  );
  const [scale, setScale] = useState<number>(
    initialOffer.creativeBinding?.placements[0]?.scale ?? 1.0,
  );
  const [selectedAiPresets, setSelectedAiPresets] = useState<MockupScenePreset[]>([]);
  const [selectedAiHeroColors, setSelectedAiHeroColors] = useState<string[]>([]);
  const [blankReadiness, setBlankReadiness] = useState<BlankFamilyReadinessItemDto | null>(null);
  const [primaryMockupId, setPrimaryMockupId] = useState<string | null>(
    initialOffer.creativeBinding?.primaryMockupAssetId ?? null,
  );
  const [renderingMockups, setRenderingMockups] = useState(false);

  const category = useMemo(() => inferCategoryFromOffer(offer), [offer]);

  const uniqueColors = useMemo(() => {
    const map = new Map<
      string,
      { colorHex: string; label: string; colorName: string; colorSlug: string }
    >();
    for (const v of offer.variants) {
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
      if (!map.has(hex)) {
        map.set(hex, {
          colorHex: hex,
          label: v.title,
          colorName,
          ...(colorSlug ? { colorSlug } : { colorSlug: hex.slice(1).toLowerCase() }),
        });
      }
    }
    return [...map.values()];
  }, [offer.variants]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) ?? profiles[0] ?? null,
    [profiles, selectedProfileId],
  );

  const selectedArtwork = useMemo(
    () => artworks.find((a) => a.id === selectedArtworkId) ?? null,
    [artworks, selectedArtworkId],
  );

  const activePreflightStatus = useMemo(() => {
    if (!activeProfile || !selectedArtwork) return null;
    const reqW = Math.ceil(activeProfile.widthInches * activeProfile.minDpi);
    const reqH = Math.ceil(activeProfile.heightInches * activeProfile.minDpi);
    const reasons: string[] = [];
    if (selectedArtwork.widthPx < reqW || selectedArtwork.heightPx < reqH) {
      reasons.push(
        `Resolution ${selectedArtwork.widthPx}x${selectedArtwork.heightPx}px is below ${reqW}x${reqH}px (${activeProfile.minDpi} DPI minimum).`,
      );
    }
    if (activeProfile.requireAlpha && !selectedArtwork.hasAlpha) {
      reasons.push('Transparent alpha channel is required for this DTG profile.');
    }
    return {
      compatible: reasons.length === 0,
      reqW,
      reqH,
      reasons,
    };
  }, [activeProfile, selectedArtwork]);

  useEffect(() => {
    let active = true;
    async function loadCreativeData() {
      const [profRes, artRes, mockRes] = await Promise.all([
        fetch('/api/creative/print-profiles/resolve', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            targetId: offer.id,
            category,
            catalogUid: offer.catalogUid,
            familyName: offer.familyName,
            printPlacementLabel: offer.printPlacementLabel ?? null,
            familyAttributes: offer.familyAttributes,
            variants: offer.variants.map((v) => ({
              externalProductUid: v.externalProductUid,
              title: v.title,
              options: v.options,
              dimensions: v.dimensions,
            })),
          }),
          cache: 'no-store',
        }),
        fetch('/api/creative/artwork-packages?limit=50&offset=0', {
          cache: 'no-store',
        }),
        fetch(`/api/creative/mockups?offerId=${encodeURIComponent(offer.id)}&latestOnly=true`, {
          cache: 'no-store',
        }),
      ]);
      if (!active) return;

      if (profRes.ok) {
        const pData = (await profRes.json()) as { items?: PrintProfileDto[] };
        const rawItems = pData.items ?? [];
        const items = rawItems.map((p) => {
          const tz = initialTemplate?.printZones.find((z) => z.placement === p.placement);
          if (tz && tz.widthInches > 0 && tz.heightInches > 0) {
            return {
              ...p,
              widthInches: tz.widthInches,
              heightInches: tz.heightInches,
              minDpi: tz.minDpi,
              name: `${p.name.replace(/\([^)]*\)$/, '').trim()} (Template ${tz.widthInches}x${tz.heightInches} in)`,
              derivationNote: `Using calibrated Product Template print zone (${tz.widthInches}" × ${tz.heightInches}" @ ${tz.minDpi} DPI).`,
            };
          }
          return p;
        });
        setProfiles(items);
        if (items[0]) {
          setSelectedProfileId((prev) =>
            prev && items.some((item) => item.id === prev) ? prev : items[0]!.id,
          );
        }
      }
      if (artRes.ok) {
        const aData = (await artRes.json()) as { items?: ArtworkPackageDto[] };
        const items = aData.items ?? [];
        setArtworks(items);
        if (items[0]) {
          const firstArtworkId = items[0].id;
          setSelectedArtworkId((prev) => prev || firstArtworkId);
        }
      }
      if (mockRes.ok) {
        const mData = (await mockRes.json()) as { items?: MockupAssetDto[] };
        const items = mData.items ?? [];
        setMockups(items);
        if (items[0]) {
          const firstMockupId = items[0].id;
          setPrimaryMockupId((prev) => prev || firstMockupId);
        }
      }

      const fabricType =
        offer.familyAttributes['Primary fabric type'] ??
        offer.familyAttributes['Primaryfabrictype'];
      const readinessRes = await fetch('/api/creative/studio-bases/readiness', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          families: [
            {
              blankFamilyKey: offer.externalFamilyKey,
              category,
              views: ['front'],
              colors: uniqueColors.map((c) => ({
                colorHex: c.colorHex,
                colorName: c.colorName,
                colorSlug: c.colorSlug,
                ...(fabricType ? { fabricType } : {}),
              })),
            },
          ],
        }),
        cache: 'no-store',
      }).catch(() => null);
      if (active && readinessRes?.ok) {
        const rData = (await readinessRes.json()) as BlankFamilyReadinessResponseDto;
        setBlankReadiness(rData.items[0] ?? null);
      }
    }
    void loadCreativeData();
    return () => {
      active = false;
    };
  }, [
    category,
    offer.id,
    offer.catalogUid,
    offer.externalFamilyKey,
    offer.familyName,
    offer.printPlacementLabel,
    offer.familyAttributes,
    offer.variants,
    uniqueColors,
    initialTemplate,
  ]);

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

  async function handleSavePricing(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const variantRetailPrices: Record<string, number> = {};
      if (strategy === 'PER_VARIANT') {
        for (const v of offer.variants) {
          const parsed = Math.round(Number(variantDollars[v.externalProductUid] ?? '0') * 100);
          variantRetailPrices[v.externalProductUid] = Math.max(1, parsed);
        }
      }
      const payload = {
        strategy,
        uniformRetailPriceCents:
          strategy === 'UNIFORM' ? Math.max(1, Math.round(Number(uniformDollars) * 100)) : null,
        variantRetailPrices,
        estimatedShippingCents: Math.max(0, Math.round(Number(shippingDollars) * 100)),
        channelFeeBps: Math.max(0, Math.min(5000, Math.round(Number(channelFeePct) * 100))),
        fixedChannelFeeCents: Math.max(0, Math.round(Number(fixedFeeDollars) * 100)),
        targetMinMarginBps: Math.max(0, Math.min(9500, Math.round(Number(minMarginPct) * 100))),
      };

      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}/pricing`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductOfferDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to save pricing configuration.');
        return;
      }
      setOffer(body);
      setFeedback(
        body.marginSummary?.allVariantsMeetFloor
          ? 'Saved retail pricing — all variants meet the margin floor.'
          : 'Saved retail pricing — warning: one or more variants are below the margin floor.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateMockups() {
    if (!selectedArtworkId || !activeProfile) {
      setError('Select an artwork package and print profile first.');
      return;
    }

    setRenderingMockups(true);
    setError(null);
    setFeedback(null);

    try {
      const matchedZone =
        initialTemplate?.printZones.find((pz) => pz.placement === activeProfile.placement) ??
        initialTemplate?.printZones[0];
      const guidedPhotoIds = [
        ...new Set([
          ...(matchedZone?.referencePhotoIds ?? []),
          ...(initialTemplate?.referencePhotoIds ?? []),
        ]),
      ];
      const guidedSpecIds = [
        ...new Set([
          ...(matchedZone?.printSpecIds ?? []),
          ...(matchedZone?.printSpecId ? [matchedZone.printSpecId] : []),
          ...(initialTemplate?.printSpecIds ?? []),
        ]),
      ];
      const guidedNotes = matchedZone?.placementNotes ?? null;

      const res = await fetch('/api/creative/mockup-jobs', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': `offer-mockup-${offer.id}-${Date.now()}`,
        },
        body: JSON.stringify({
          targetType: 'OFFER',
          targetId: offer.id,
          category,
          blankFamilyKey: offer.externalFamilyKey,
          artworkPackageId: selectedArtworkId,
          printProfileId: activeProfile.id,
          printProfile: activeProfile,
          placement: activeProfile.placement,
          ...(guidedPhotoIds.length > 0
            ? {
                referencePhotoIds: guidedPhotoIds.slice(0, 12),
                printSpecIds: guidedSpecIds.slice(0, 8),
                placementNotes: guidedNotes,
                useGuidedAi: true,
              }
            : {}),
          colors: uniqueColors.slice(0, 36).map((c) => {
            const resolved = blankReadiness?.colorResolutions.find(
              (r) => r.colorHex.toLowerCase() === c.colorHex.toLowerCase(),
            );
            return {
              colorHex: c.colorHex,
              label: c.label,
              colorName: c.colorName,
              colorSlug: c.colorSlug,
              ...(resolved ? { textilePattern: resolved.inferredPattern } : {}),
            };
          }),
          xOffsetPx,
          yOffsetPx,
          scale,
          aiScenePresets: selectedAiPresets,
          ...(selectedAiPresets.length > 0 && selectedAiHeroColors.length > 0
            ? { aiHeroColors: selectedAiHeroColors }
            : {}),
        }),
      });

      const job = (await res.json().catch(() => ({}))) as MockupRenderJobDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(job.message ?? 'Failed to start mockup render job.');
        return;
      }

      let currentJob = job;
      for (
        let i = 0;
        i < 90 && (currentJob.status === 'PENDING' || currentJob.status === 'RUNNING');
        i++
      ) {
        await new Promise((r) => setTimeout(r, 500));
        const poll = await fetch(
          `/api/creative/mockup-jobs/${encodeURIComponent(currentJob.jobId)}`,
          { cache: 'no-store' },
        );
        if (poll.ok) {
          currentJob = (await poll.json()) as MockupRenderJobDto;
        }
      }

      const mockRes = await fetch(
        `/api/creative/mockups?offerId=${encodeURIComponent(offer.id)}&latestOnly=true`,
        { cache: 'no-store' },
      );
      if (mockRes.ok) {
        const mData = (await mockRes.json()) as { items?: MockupAssetDto[] };
        const items = mData.items ?? [];
        setMockups(items);
        if (items[0] && (!primaryMockupId || !items.some((m) => m.id === primaryMockupId))) {
          setPrimaryMockupId(items[0].id);
        }
      }

      setFeedback(`Mockup render job finished with status ${currentJob.status}.`);
    } finally {
      setRenderingMockups(false);
    }
  }

  async function handleSaveCreativeBinding() {
    const artwork = artworks.find((a) => a.id === selectedArtworkId);
    if (!artwork || !activeProfile) {
      setError('Select a validated artwork package and print profile.');
      return;
    }

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const mockupIds = mockups.map((m) => m.id);
      const chosenPrimary =
        primaryMockupId && mockupIds.includes(primaryMockupId)
          ? primaryMockupId
          : (mockupIds[0] ?? null);

      const nextPlacement = {
        placement: activeProfile.placement,
        printProfileId: activeProfile.id,
        artworkPackageId: artwork.id,
        artworkContentHash: artwork.contentHash,
        xOffsetPx,
        yOffsetPx,
        scale,
      };
      const mergedPlacements = [
        ...(offer.creativeBinding?.placements ?? []).filter(
          (p) => p.placement !== activeProfile.placement,
        ),
        nextPlacement,
      ];

      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}/creative`,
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
      const body = (await res.json().catch(() => ({}))) as ProductOfferDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to save creative binding.');
        return;
      }
      setOffer(body);
      setPrimaryMockupId(chosenPrimary);
      setFeedback('Saved artwork placement & mockup binding to offer.');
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
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}/status`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductOfferDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Cannot update offer status.');
        return;
      }
      setOffer(body);
      setFeedback(
        body.status === 'READY_FOR_REVIEW'
          ? 'Offer marked READY_FOR_REVIEW for Stage 3 HITL.'
          : 'Offer returned to DRAFT.',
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
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-white">{offer.title}</h1>
            <span
              data-testid="offer-status-badge"
              className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                offer.status === 'READY_FOR_REVIEW'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              {offer.status}
            </span>
            {offer.productTemplateId ? (
              <Link
                href={`/product-templates/${encodeURIComponent(offer.productTemplateId)}`}
                data-testid="offer-template-badge"
                className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300 hover:border-sky-400 hover:text-sky-200"
              >
                From Template ↗
              </Link>
            ) : null}
            {(initialTemplate?.referencePhotoIds?.length ?? 0) > 0 ? (
              <span
                data-testid="offer-guided-ai-badge"
                className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300"
              >
                Guided AI Ready &middot; {initialTemplate?.referencePhotoIds?.length ?? 0} photo(s) &middot;{' '}
                {initialTemplate?.printSpecIds?.length ?? 0} guide(s)
              </span>
            ) : null}
          </div>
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
            Configure Another Variant Set &rarr;
          </Link>
          {canOperate ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRefreshPrices()}
                className="rounded-md border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:border-emerald-500/60 disabled:opacity-50"
              >
                Refresh Prices
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void handleTransitionStatus(
                    offer.status === 'READY_FOR_REVIEW' ? 'DRAFT' : 'READY_FOR_REVIEW',
                  )
                }
                className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {offer.status === 'READY_FOR_REVIEW'
                  ? 'Return to Draft'
                  : 'Mark Ready for Review'}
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

      {/* Stage 2 Retail Pricing & Gross Margin Guardrails */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Retail Pricing &amp; Margin Guardrails (INV-MERCH-02)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              All variants must meet the target gross margin floor after Gelato base cost,
              estimated shipping, and channel fees.
            </p>
          </div>
          {offer.marginSummary ? (
            <span
              data-testid="offer-margin-summary-badge"
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                offer.marginSummary.allVariantsMeetFloor
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              Min Margin: {(offer.marginSummary.minMarginBps / 100).toFixed(1)}% (Floor:{' '}
              {(offer.marginSummary.targetMinMarginBps / 100).toFixed(1)}%)
            </span>
          ) : null}
        </div>

        <form onSubmit={(e) => void handleSavePricing(e)} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs text-slate-400">
              Pricing Strategy
              <select
                disabled={!canOperate}
                value={strategy}
                onChange={(e) => setStrategy(e.target.value as OfferPricingStrategy)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="UNIFORM">Uniform Retail Price</option>
                <option value="PER_VARIANT">Per-Variant Retail Price</option>
              </select>
            </label>

            {strategy === 'UNIFORM' ? (
              <label className="text-xs text-slate-400">
                Uniform Retail ({offer.currency})
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  disabled={!canOperate}
                  value={uniformDollars}
                  onChange={(e) => setUniformDollars(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </label>
            ) : null}

            <label className="text-xs text-slate-400">
              Est. Shipping ({offer.currency})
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
              Fixed Fee ({offer.currency}) &amp; Floor (%)
              <div className="mt-1 flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canOperate}
                  value={fixedFeeDollars}
                  onChange={(e) => setFixedFeeDollars(e.target.value)}
                  aria-label="Fixed channel fee"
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
                  aria-label="Minimum margin percent"
                  className="w-1/2 rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                />
              </div>
            </label>
          </div>

          {strategy === 'PER_VARIANT' ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {offer.variants.map((v) => (
                <label
                  key={v.externalProductUid}
                  className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300"
                >
                  <span className="truncate">{v.title}</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    disabled={!canOperate}
                    value={variantDollars[v.externalProductUid] ?? '34.99'}
                    onChange={(e) =>
                      setVariantDollars((prev) => ({
                        ...prev,
                        [v.externalProductUid]: e.target.value,
                      }))
                    }
                    className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right text-xs text-white"
                  />
                </label>
              ))}
            </div>
          ) : null}

          {canOperate ? (
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              Save Retail Pricing
            </button>
          ) : null}
        </form>
      </section>

      {/* Stage 2 Artwork Attachment & Hybrid Mockup Studio */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Artwork Placement &amp; Hybrid Mockup Studio
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Deterministic 2D studio composites render for every selected colorway; optionally
              add Gemini AI lifestyle scenes.
            </p>
          </div>
          <Link
            href="/studio"
            className="text-xs font-medium text-emerald-400 hover:underline"
          >
            Manage Artwork Library &rarr;
          </Link>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-4">
          <label className="text-xs text-slate-400">
            Artwork Package
            <select
              disabled={!canOperate}
              value={selectedArtworkId}
              onChange={(e) => setSelectedArtworkId(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              <option value="">Select artwork...</option>
              {artworks.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.widthPx}x{a.heightPx})
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-400">
            Print Profile
            <select
              disabled={!canOperate}
              value={selectedProfileId}
              onChange={(e) => setSelectedProfileId(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              <option value="">Select profile...</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs text-slate-400">
            Offsets X / Y (px)
            <div className="mt-1 flex gap-2">
              <input
                type="number"
                disabled={!canOperate}
                value={xOffsetPx}
                onChange={(e) => setXOffsetPx(Number(e.target.value) || 0)}
                aria-label="X offset px"
                className="w-1/2 rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              />
              <input
                type="number"
                disabled={!canOperate}
                value={yOffsetPx}
                onChange={(e) => setYOffsetPx(Number(e.target.value) || 0)}
                aria-label="Y offset px"
                className="w-1/2 rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              />
            </div>
          </label>

          <label className="text-xs text-slate-400">
            Scale (0.25 – 2.0)
            <input
              type="number"
              step="0.05"
              min="0.25"
              max="2.0"
              disabled={!canOperate}
              value={scale}
              onChange={(e) => setScale(Number(e.target.value) || 1)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            />
          </label>
        </div>

        {activeProfile ? (
          <div
            data-testid="dynamic-print-profile-card"
            className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-white">{activeProfile.name}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    activeProfile.source === 'DYNAMIC_VARIANT'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {activeProfile.source === 'DYNAMIC_VARIANT'
                    ? 'Derived from Gelato Variant'
                    : 'Category Fallback'}
                </span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                  Gelato files[].type: <code>{activeProfile.defaultFileType}</code>
                </span>
              </div>

              {activePreflightStatus ? (
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    activePreflightStatus.compatible
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {activePreflightStatus.compatible
                    ? `✓ Artwork Compatible (${activePreflightStatus.reqW}x${activePreflightStatus.reqH} px min)`
                    : `✗ ${activePreflightStatus.reasons[0]}`}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-slate-400">
              Dimensions: {activeProfile.widthInches}&quot; &times; {activeProfile.heightInches}
              &quot; ({Math.ceil(activeProfile.widthInches * activeProfile.minDpi)} &times;{' '}
              {Math.ceil(activeProfile.heightInches * activeProfile.minDpi)} px @{' '}
              {activeProfile.minDpi} DPI) &bull; Bleed: {activeProfile.bleedMarginPx} px &bull;{' '}
              {activeProfile.requireAlpha ? 'Alpha transparency required' : 'Opaque or transparent OK'}
            </p>
            {activeProfile.derivationNote ? (
              <p className="mt-1 text-[11px] text-slate-500">{activeProfile.derivationNote}</p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <span className="text-slate-400">Optional AI Lifestyle Scenes:</span>
          {AI_PRESETS.map((preset) => {
            const checked = selectedAiPresets.includes(preset.id);
            return (
              <label key={preset.id} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  disabled={!canOperate}
                  checked={checked}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedAiPresets((prev) =>
                        prev.length < 4 ? [...prev, preset.id] : prev,
                      );
                    } else {
                      setSelectedAiPresets((prev) => prev.filter((id) => id !== preset.id));
                    }
                  }}
                />
                <span>{preset.label}</span>
              </label>
            );
          })}
        </div>

        {selectedAiPresets.length > 0 && uniqueColors.length > 0 ? (
          <div
            data-testid="ai-hero-colors-picker"
            className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
          >
            <span className="text-slate-400">Hero Colorways for AI Scenes (max 2):</span>
            {uniqueColors.slice(0, 36).map((c) => {
              const selected = selectedAiHeroColors.includes(c.colorHex);
              return (
                <button
                  key={c.colorHex}
                  type="button"
                  disabled={!canOperate}
                  onClick={() => {
                    setSelectedAiHeroColors((prev) =>
                      prev.includes(c.colorHex)
                        ? prev.filter((h) => h !== c.colorHex)
                        : prev.length < 2
                          ? [...prev, c.colorHex]
                          : [prev[1]!, c.colorHex],
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] ${
                    selected
                      ? 'border-emerald-400 bg-emerald-950/60 text-emerald-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-slate-600"
                    style={{ backgroundColor: c.colorHex }}
                  />
                  <span>{c.colorName}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {blankReadiness ? (
          <div
            data-testid="offer-textile-readiness"
            className="mt-3 space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-200">Blank Textile Readiness:</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    blankReadiness.status === 'PHOTOREAL_READY'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : blankReadiness.status === 'PARTIAL'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {blankReadiness.status === 'PHOTOREAL_READY'
                    ? 'Photoreal Ready'
                    : blankReadiness.status === 'PARTIAL'
                      ? 'Partial'
                      : 'SVG Fallback'}
                </span>
              </div>
              <Link
                href={`/studio/blanks?blankFamilyKey=${encodeURIComponent(offer.externalFamilyKey)}&category=${encodeURIComponent(category)}&title=${encodeURIComponent(offer.familyName)}`}
                className="text-[11px] font-medium text-emerald-300 hover:underline"
              >
                Calibrate Blank &rarr;
              </Link>
            </div>

            {blankReadiness.colorResolutions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {blankReadiness.colorResolutions.map((cr) => (
                  <span
                    key={`${cr.colorHex}-${cr.colorSlug ?? cr.colorName ?? ''}`}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] ${
                      cr.missingPatternOverride
                        ? 'border-amber-500/50 bg-amber-950/40 text-amber-200'
                        : 'border-slate-800 bg-slate-900 text-slate-300'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cr.colorHex }}
                    />
                    <span>{cr.colorName ?? cr.colorHex}</span>
                    <span className="text-slate-500">
                      ({cr.inferredPattern} &rarr; {cr.resolvedTier})
                    </span>
                  </span>
                ))}
              </div>
            ) : null}

            {blankReadiness.missingPatternColorSlugs.length > 0 ? (
              <div
                data-testid="missing-pattern-warning"
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-600/60 bg-amber-950/40 px-3 py-2 text-[11px] text-amber-200"
              >
                <span>
                  Patterned colorway(s) missing exact photo:{' '}
                  <strong>{blankReadiness.missingPatternColorSlugs.join(', ')}</strong>. Upload an
                  exact blank photo to avoid SVG fallback.
                </span>
                <Link
                  href={`/studio/blanks?blankFamilyKey=${encodeURIComponent(offer.externalFamilyKey)}&category=${encodeURIComponent(category)}&textilePattern=PATTERNED&tintMode=NONE&colorSlug=${encodeURIComponent(blankReadiness.missingPatternColorSlugs[0] ?? '')}`}
                  className="font-semibold text-amber-300 underline hover:text-amber-100"
                >
                  Upload Exact Photo &rarr;
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}

        {selectedArtwork?.opaqueBackgroundWarning && activeProfile?.requireAlpha ? (
          <div className="mt-3 rounded-lg border border-amber-600/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            Heads up: this artwork has &gt;95% opaque pixels. On light or patterned DTG garments
            it will print as a full rectangular box unless background transparency is added.
          </div>
        ) : null}

        {canOperate ? (
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy || renderingMockups || !selectedArtworkId || !selectedProfileId}
              onClick={() => void handleGenerateMockups()}
              className="rounded-md bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {renderingMockups ? 'Rendering Mockups...' : 'Generate Studio Mockups'}
            </button>
            <button
              type="button"
              disabled={busy || !selectedArtworkId || !selectedProfileId}
              onClick={() => void handleSaveCreativeBinding()}
              className="rounded-md bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              Save Creative Binding
            </button>
          </div>
        ) : null}

        {mockups.length > 0 ? (
          <div
            data-testid="offer-mockup-gallery"
            className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-4"
          >
            {mockups.map((m) => {
              const isPrimary = primaryMockupId === m.id;
              const matchedColor = uniqueColors.find(
                (c) => c.colorHex.toLowerCase() === m.colorHex.toLowerCase(),
              );
              const studioLabel = matchedColor
                ? `${matchedColor.colorName} · ${m.colorHex}`
                : `Studio ${m.colorHex}`;
              return (
                <div
                  key={m.id}
                  data-testid="mockup-card"
                  className={`rounded-lg border p-2.5 ${
                    isPrimary
                      ? 'border-emerald-500 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <img
                    src={`/api/creative/mockups/${encodeURIComponent(m.id)}/image`}
                    alt={`${m.kind} ${m.colorHex}`}
                    className="h-36 w-full rounded object-contain"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-slate-300" title={studioLabel}>
                      {m.kind === 'AI_LIFESTYLE' ? m.scenePreset : studioLabel}
                    </span>
                    {canOperate ? (
                      <button
                        type="button"
                        onClick={() => setPrimaryMockupId(m.id)}
                        className={`rounded px-2 py-0.5 font-medium ${
                          isPrimary
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-700 text-slate-300 hover:border-emerald-500'
                        }`}
                      >
                        {isPrimary ? 'Primary' : 'Set Primary'}
                      </button>
                    ) : isPrimary ? (
                      <span className="font-semibold text-emerald-300">Primary</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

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
                <th className="py-2 pr-3">Base Unit Cost</th>
                <th className="py-2 pr-3">Retail Price</th>
                <th className="py-2 pr-3">Net Margin</th>
                {canOperate ? <th className="py-2 text-right">Action</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {offer.variants.map((v) => {
                const margin = offer.marginSummary?.variants.find(
                  (m) => m.externalProductUid === v.externalProductUid,
                );
                return (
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
                    <td className="py-2.5 pr-3 font-semibold text-emerald-300">
                      {formatMoney(v.unitCostCents, v.currency)}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200">
                      {margin ? formatMoney(margin.retailPriceCents, v.currency) : '—'}
                    </td>
                    <td className="py-2.5 pr-3">
                      {margin ? (
                        <span
                          className={
                            margin.meetsFloor
                              ? 'font-semibold text-emerald-300'
                              : 'font-semibold text-rose-300'
                          }
                        >
                          {(margin.grossMarginBps / 100).toFixed(1)}% (
                          {formatMoney(margin.netProfitCents, v.currency)})
                        </span>
                      ) : (
                        <span className="text-slate-500">Not priced</span>
                      )}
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
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

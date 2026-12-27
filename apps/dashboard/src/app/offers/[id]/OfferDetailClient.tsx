'use client';

import type {
  ArtworkPackageDto,
  BlankFamilyReadinessItemDto,
  BlankFamilyReadinessResponseDto,
  CilqeProductTemplateDto,
  MockupAssetDto,
  MockupRenderItemResultDto,
  MockupRenderJobDto,
  MockupRenderJobStatus,
  MockupScenePreset,
  OfferPlacementBindingDto,
  OfferPricingConfigDto,
  OfferPricingStrategy,
  PrintPlacement,
  PrintProfileDto,
  ProductOfferDto,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { MockupLightbox, type LightboxMockupItem } from '@/components/MockupLightbox';
import {
  StickyMarginReceiptCard,
  type WorstCaseReceiptMetrics,
} from '@/components/merchandising/StickyMarginReceiptCard';
import { resolveSwatchHex } from '@/components/ProductFamilyVisual';
import { classifyTextileAppearanceClient } from '@/app/product-templates/wizard/wizard-helpers';
import { formatPublishingEligibilityBadge } from '@/lib/print-spec-ui-helpers';
import {
  computeLiveOfferMarginSummary,
  computeLiveVariantMargin,
  computeMinRetailCentsForMarginFloor,
  extractVariantDisplay,
  formatFriendlyErrorMessage,
  formatMoney,
  formatRelativeTime,
  inferCategoryFromOffer,
  roundUpToCharmPriceCents,
  slugifyFilename,
} from './offer-workbench-helpers';

export interface OfferDetailClientProps {
  readonly initialOffer: ProductOfferDto;
  readonly initialTemplate?: CilqeProductTemplateDto | null;
  readonly userRoles: readonly Role[];
}

const AI_PRESETS: ReadonlyArray<{ id: MockupScenePreset; label: string; hint: string }> = [
  { id: 'minimal-studio-model', label: 'Minimal Studio', hint: 'Clean studio model shot' },
  { id: 'cafe-tabletop', label: 'Cafe Tabletop', hint: 'Warm lifestyle flat-lay' },
  { id: 'gallery-wall-frame', label: 'Gallery Wall', hint: 'Framed interior setting' },
  { id: 'urban-streetwear', label: 'Urban Streetwear', hint: 'Outdoor editorial look' },
];

type MockupGalleryFilter = 'ALL' | 'STUDIO_2D' | 'AI_LIFESTYLE';

interface ToastState {
  readonly kind: 'success' | 'warning' | 'error';
  readonly message: string;
}

interface RenderProgressState {
  readonly jobId: string;
  readonly status: MockupRenderJobStatus;
  readonly expectedTotal: number;
  readonly completedCount: number;
  readonly failedCount: number;
  readonly failedItems: readonly MockupRenderItemResultDto[];
}

function placementDisplayName(placement: PrintPlacement): string {
  switch (placement) {
    case 'default':
      return 'Front';
    case 'back':
      return 'Back';
    case 'sleeve_left':
      return 'Left Sleeve';
    case 'sleeve_right':
      return 'Right Sleeve';
    case 'neck_inner':
      return 'Neck Inner';
    case 'neck_outer':
      return 'Neck Outer';
    default:
      return placement;
  }
}

export function OfferDetailClient({
  initialOffer,
  initialTemplate = null,
  userRoles,
}: OfferDetailClientProps) {
  const router = useRouter();
  const canOperate = userRoles.includes('operator') || userRoles.includes('admin');

  const [offer, setOffer] = useState<ProductOfferDto>(initialOffer);
  const [title, setTitle] = useState(initialOffer.title);

  // Granular action states
  const [savingName, setSavingName] = useState(false);
  const [refreshingPrices, setRefreshingPrices] = useState(false);
  const [savingPricing, setSavingPricing] = useState(false);
  const [savingCreative, setSavingCreative] = useState(false);
  const [savingPrimary, setSavingPrimary] = useState(false);
  const [transitioningStatus, setTransitioningStatus] = useState(false);
  const [deletingOffer, setDeletingOffer] = useState(false);
  const [removingVariantUid, setRemovingVariantUid] = useState<string | null>(null);
  const [deletingMockupId, setDeletingMockupId] = useState<string | null>(null);
  const [uploadingArtwork, setUploadingArtwork] = useState(false);
  const [renderingMockups, setRenderingMockups] = useState(false);
  const [renderProgress, setRenderProgress] = useState<RenderProgressState | null>(null);

  // Confirmations & notifications
  const [deleteOfferModalOpen, setDeleteOfferModalOpen] = useState(false);
  const [confirmRemoveVariantUid, setConfirmRemoveVariantUid] = useState<string | null>(null);
  const [confirmDeleteMockupId, setConfirmDeleteMockupId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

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
  const [showAdvancedOffsets, setShowAdvancedOffsets] = useState<boolean>(
    () =>
      (initialOffer.creativeBinding?.placements[0]?.xOffsetPx ?? 0) !== 0 ||
      (initialOffer.creativeBinding?.placements[0]?.yOffsetPx ?? 0) !== 0 ||
      (initialOffer.creativeBinding?.placements[0]?.scale ?? 1) !== 1,
  );
  const [selectedStudioColorHexes, setSelectedStudioColorHexes] = useState<string[]>([]);
  const [selectedAiPresets, setSelectedAiPresets] = useState<MockupScenePreset[]>([]);
  const [selectedAiHeroColors, setSelectedAiHeroColors] = useState<string[]>([]);
  const [blankReadiness, setBlankReadiness] = useState<BlankFamilyReadinessItemDto | null>(null);
  const [primaryMockupId, setPrimaryMockupId] = useState<string | null>(
    initialOffer.creativeBinding?.primaryMockupAssetId ?? null,
  );

  // Gallery, Lightbox, and Variant filter state
  const [galleryFilter, setGalleryFilter] = useState<MockupGalleryFilter>('ALL');
  const [lightboxState, setLightboxState] = useState<{
    scope: 'all' | 'filtered';
    index: number;
  } | null>(null);
  const [variantFilter, setVariantFilter] = useState('');

  const category = useMemo(() => inferCategoryFromOffer(offer), [offer]);
  const isGuidedAiReady = (initialTemplate?.referencePhotoIds?.length ?? 0) > 0;

  const uniqueColors = useMemo(() => {
    const map = new Map<
      string,
      {
        colorHex: string;
        label: string;
        colorName: string;
        colorSlug: string;
        textilePattern: ReturnType<typeof classifyTextileAppearanceClient>['textilePattern'];
        patternSubtype: ReturnType<typeof classifyTextileAppearanceClient>['patternSubtype'];
        contrastSpec: ReturnType<typeof classifyTextileAppearanceClient>['contrastSpec'];
      }
    >();
    for (const v of offer.variants) {
      const hex = resolveSwatchHex(v.title, v.colorHex);
      const { colorName, colorSlug } = extractVariantDisplay(v);
      const key = colorSlug || hex.toLowerCase();
      if (!map.has(key)) {
        const classified = classifyTextileAppearanceClient({
          category,
          colorName,
          fabricType: offer.fabricSummary ?? null,
          familyName: offer.familyName,
          familyAttributes: offer.familyAttributes,
        });
        map.set(key, {
          colorHex: classified.contrastSpec?.bodyHex ?? hex,
          label: v.title,
          colorName,
          colorSlug: colorSlug || hex.slice(1).toLowerCase(),
          textilePattern: classified.textilePattern,
          patternSubtype: classified.patternSubtype,
          contrastSpec: classified.contrastSpec,
        });
      }
    }
    return [...map.values()];
  }, [offer.variants, offer.fabricSummary, offer.familyName, offer.familyAttributes, category]);

  // Default studio render color selection to all unique colors on initial load / variant change
  useEffect(() => {
    setSelectedStudioColorHexes((prev) => {
      const validHexes = uniqueColors.slice(0, 36).map((c) => c.colorHex);
      if (prev.length === 0) return validHexes;
      const retained = prev.filter((hex) => validHexes.includes(hex));
      return retained.length > 0 ? retained : validHexes;
    });
  }, [uniqueColors]);

  // Auto-dismiss floating toast
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  function notifySuccess(msg: string) {
    setError(null);
    setFeedback(msg);
    setToast({ kind: 'success', message: msg });
  }

  function notifyWarning(msg: string) {
    setError(null);
    setFeedback(msg);
    setToast({ kind: 'warning', message: msg });
  }

  function notifyError(msg: string) {
    const clean = formatFriendlyErrorMessage(msg);
    setFeedback(null);
    setError(clean);
    setToast({ kind: 'error', message: clean });
  }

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

  // Live Pricing Config & Client-Side Margin Preview
  const draftPricingConfig: OfferPricingConfigDto = useMemo(() => {
    const variantRetailPrices: Record<string, number> = {};
    if (strategy === 'PER_VARIANT') {
      for (const v of offer.variants) {
        const parsed = Math.round(Number(variantDollars[v.externalProductUid] ?? '0') * 100);
        variantRetailPrices[v.externalProductUid] = Math.max(0, parsed);
      }
    }
    return {
      strategy,
      uniformRetailPriceCents:
        strategy === 'UNIFORM' ? Math.max(0, Math.round(Number(uniformDollars) * 100)) : null,
      variantRetailPrices,
      estimatedShippingCents: Math.max(0, Math.round(Number(shippingDollars || '0') * 100)),
      channelFeeBps: Math.max(0, Math.min(5000, Math.round(Number(channelFeePct || '0') * 100))),
      fixedChannelFeeCents: Math.max(0, Math.round(Number(fixedFeeDollars || '0') * 100)),
      targetMinMarginBps: Math.max(
        0,
        Math.min(9500, Math.round(Number(minMarginPct || '0') * 100)),
      ),
    };
  }, [
    strategy,
    uniformDollars,
    variantDollars,
    shippingDollars,
    channelFeePct,
    fixedFeeDollars,
    minMarginPct,
    offer.variants,
  ]);

  const liveMarginSummary = useMemo(
    () => computeLiveOfferMarginSummary(offer.variants, draftPricingConfig, offer.currency),
    [offer.variants, draftPricingConfig, offer.currency],
  );

  const isPricingDirty = useMemo(() => {
    const saved = offer.pricing;
    if (!saved) return true;
    if (saved.strategy !== draftPricingConfig.strategy) return true;
    if (saved.estimatedShippingCents !== draftPricingConfig.estimatedShippingCents) return true;
    if (saved.channelFeeBps !== draftPricingConfig.channelFeeBps) return true;
    if (saved.fixedChannelFeeCents !== draftPricingConfig.fixedChannelFeeCents) return true;
    if (saved.targetMinMarginBps !== draftPricingConfig.targetMinMarginBps) return true;
    if (saved.strategy === 'UNIFORM') {
      return saved.uniformRetailPriceCents !== draftPricingConfig.uniformRetailPriceCents;
    }
    return offer.variants.some(
      (v) =>
        saved.variantRetailPrices[v.externalProductUid] !==
        draftPricingConfig.variantRetailPrices[v.externalProductUid],
    );
  }, [offer.pricing, offer.variants, draftPricingConfig]);

  const isTitleDirty = title.trim() !== offer.title;

  const isCreativeDirty = useMemo(() => {
    const saved = offer.creativeBinding;
    if (!saved) return Boolean(selectedArtworkId || primaryMockupId);
    const activePlacement = activeProfile?.placement ?? 'default';
    const matchingSaved = saved.placements.find((p) => p.placement === activePlacement);
    if (!matchingSaved) return true;
    if (matchingSaved.artworkPackageId !== selectedArtworkId) return true;
    if (matchingSaved.printProfileId !== selectedProfileId) return true;
    if (matchingSaved.xOffsetPx !== xOffsetPx || matchingSaved.yOffsetPx !== yOffsetPx) return true;
    if (matchingSaved.scale !== scale) return true;
    if (saved.primaryMockupAssetId !== primaryMockupId) return true;
    return false;
  }, [
    offer.creativeBinding,
    activeProfile,
    selectedArtworkId,
    selectedProfileId,
    xOffsetPx,
    yOffsetPx,
    scale,
    primaryMockupId,
  ]);

  // Warn before closing tab if there are unsaved pricing/creative edits
  useEffect(() => {
    if (!canOperate) return;
    if (!isTitleDirty && (!offer.pricing || !isPricingDirty) && (!offer.creativeBinding || !isCreativeDirty)) {
      return;
    }
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [canOperate, isTitleDirty, isPricingDirty, isCreativeDirty, offer.pricing, offer.creativeBinding]);

  // Auto-price helpers
  const highestCostVariant = useMemo(() => {
    return offer.variants.reduce(
      (max, v) => (v.unitCostCents > max.unitCostCents ? v : max),
      offer.variants[0]!,
    );
  }, [offer.variants]);

  const uniformFloorCents = useMemo(
    () =>
      computeMinRetailCentsForMarginFloor({
        unitCostCents: highestCostVariant.unitCostCents,
        estimatedShippingCents: draftPricingConfig.estimatedShippingCents,
        channelFeeBps: draftPricingConfig.channelFeeBps,
        fixedChannelFeeCents: draftPricingConfig.fixedChannelFeeCents,
        targetMinMarginBps: draftPricingConfig.targetMinMarginBps,
      }),
    [highestCostVariant, draftPricingConfig],
  );

  const uniformCharmCents = useMemo(
    () => roundUpToCharmPriceCents(uniformFloorCents),
    [uniformFloorCents],
  );

  const worstCaseVariantMargin = useMemo(() => {
    if (!liveMarginSummary || liveMarginSummary.variants.length === 0) return null;
    return liveMarginSummary.variants.reduce(
      (worst, curr) => (curr.grossMarginBps < worst.grossMarginBps ? curr : worst),
      liveMarginSummary.variants[0]!,
    );
  }, [liveMarginSummary]);

  const belowFloorCount = useMemo(() => {
    if (!liveMarginSummary) return 0;
    return liveMarginSummary.variants.filter((v) => !v.meetsFloor).length;
  }, [liveMarginSummary]);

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

      if (!isGuidedAiReady) {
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
    }
    void loadCreativeData();
    return () => {
      active = false;
    };
  }, [
    category,
    isGuidedAiReady,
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

  const lastPriceSyncLabel = formatRelativeTime(offer.variants[0]?.priceFetchedAt);

  // Readiness evaluation (mirrors backend `ProductOffer.transitionStatus`)
  const pricingSavedAndHealthy = Boolean(
    offer.pricing && offer.marginSummary && offer.marginSummary.allVariantsMeetFloor,
  );
  const creativeSavedAndComplete = Boolean(
    offer.creativeBinding &&
      offer.creativeBinding.placements.some((p) => p.placement === 'default') &&
      offer.creativeBinding.primaryMockupAssetId !== null,
  );
  const publishingEligibility = offer.publishingEligibility ?? 'LIVE_READY';
  const eligibilityWarnings = offer.unverifiedPrintSpecWarnings ?? [];
  const eligibilityBadge = formatPublishingEligibilityBadge(publishingEligibility);
  const isBlockedByPrintSpec = publishingEligibility === 'BLOCKED';
  const allReadinessMet =
    pricingSavedAndHealthy && creativeSavedAndComplete && !isBlockedByPrintSpec;

  const readinessBlockers = useMemo(() => {
    const list: string[] = [];
    if (isBlockedByPrintSpec) {
      list.push(
        'Verify TIER_3_STRUCTURAL print spec (supplier guide or physical sample) on the linked template',
      );
    }
    if (!offer.pricing || !offer.marginSummary) {
      list.push('Save retail pricing');
    } else if (!offer.marginSummary.allVariantsMeetFloor) {
      list.push('Raise pricing so all variants meet the margin floor');
    }
    if (!offer.creativeBinding) {
      list.push('Save artwork placement & primary mockup');
    } else {
      if (!offer.creativeBinding.placements.some((p) => p.placement === 'default')) {
        list.push('Bind a Front (default) artwork placement');
      }
      if (!offer.creativeBinding.primaryMockupAssetId) {
        list.push('Select a primary mockup and save creative binding');
      }
    }
    return list;
  }, [isBlockedByPrintSpec, offer.pricing, offer.marginSummary, offer.creativeBinding]);

  // Filtered mockups + Lightbox mapping
  const studioMockupCount = useMemo(
    () => mockups.filter((m) => m.kind === 'STUDIO_2D').length,
    [mockups],
  );
  const aiMockupCount = useMemo(
    () => mockups.filter((m) => m.kind === 'AI_LIFESTYLE').length,
    [mockups],
  );

  const filteredMockups = useMemo(() => {
    if (galleryFilter === 'ALL') return mockups;
    return mockups.filter((m) => m.kind === galleryFilter);
  }, [mockups, galleryFilter]);

  function toLightboxItem(m: MockupAssetDto): LightboxMockupItem {
    const matchedColor = uniqueColors.find(
      (c) => c.colorHex.toLowerCase() === m.colorHex.toLowerCase(),
    );
    const colorName = matchedColor?.colorName ?? m.colorHex;
    const ext = m.mimeType.replace('image/', '') || 'webp';
    const sceneLabel = m.scenePreset
      ? m.scenePreset
          .split('-')
          .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
          .join(' ')
      : null;
    return {
      id: m.id,
      imageUrl: `/api/creative/mockups/${encodeURIComponent(m.id)}/image`,
      title:
        m.kind === 'AI_LIFESTYLE'
          ? `${sceneLabel ?? 'AI Lifestyle'} · ${colorName}`
          : `${colorName} · ${m.view.toUpperCase()}`,
      subtitle: `${offer.title} (${offer.familyName})`,
      kind: m.kind,
      scenePreset: m.scenePreset,
      colorHex: m.colorHex,
      colorName,
      view: m.view,
      widthPx: m.widthPx,
      heightPx: m.heightPx,
      mimeType: m.mimeType,
      createdAt: m.createdAt,
      isPrimary: primaryMockupId === m.id,
      downloadFilename: `${slugifyFilename(offer.title)}-${slugifyFilename(colorName)}-${m.view}.${ext}`,
    };
  }

  const allLightboxItems = useMemo(
    () => mockups.map(toLightboxItem),
    [mockups, uniqueColors, primaryMockupId, offer.title, offer.familyName],
  );

  const filteredLightboxItems = useMemo(
    () => filteredMockups.map(toLightboxItem),
    [filteredMockups, uniqueColors, primaryMockupId, offer.title, offer.familyName],
  );

  const primaryMockup = useMemo(
    () => mockups.find((m) => m.id === primaryMockupId) ?? mockups[0] ?? null,
    [mockups, primaryMockupId],
  );

  const activeLightboxItems =
    lightboxState?.scope === 'filtered' ? filteredLightboxItems : allLightboxItems;

  // Filtered variants table
  const filteredVariants = useMemo(() => {
    const q = variantFilter.trim().toLowerCase();
    if (!q) return offer.variants;
    return offer.variants.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.externalProductUid.toLowerCase().includes(q),
    );
  }, [offer.variants, variantFilter]);

  async function handleRename(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSavingName(true);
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
        notifyError(body.message ?? 'Failed to rename offer.');
        return;
      }
      setOffer(body);
      setTitle(body.title);
      notifySuccess('Renamed Single Product Offer.');
    } finally {
      setSavingName(false);
    }
  }

  async function handleRemoveVariant(uid: string) {
    const remaining = offer.variants
      .filter((v) => v.externalProductUid !== uid)
      .map((v) => v.externalProductUid);
    if (remaining.length === 0) {
      notifyError('An offer must retain at least 1 variant.');
      return;
    }

    setRemovingVariantUid(uid);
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
        notifyError(body.message ?? 'Failed to remove variant.');
        return;
      }
      setOffer(body);
      setConfirmRemoveVariantUid(null);
      notifySuccess(`Removed variant (${body.variants.length} remaining).`);
    } finally {
      setRemovingVariantUid(null);
    }
  }

  async function handleRefreshPrices() {
    setRefreshingPrices(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}/refresh-live`,
        { method: 'POST' },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        notifyError(body.message ?? 'Failed to refresh live prices.');
        return;
      }
      const body = (await res.json()) as {
        offer: ProductOfferDto;
        refreshedCount: number;
      };
      setOffer(body.offer);
      notifySuccess(
        `Refreshed ${body.refreshedCount} variant price(s) for ${offer.country}/${offer.currency}.`,
      );
    } finally {
      setRefreshingPrices(false);
    }
  }

  async function handleSavePricing(e: FormEvent) {
    e.preventDefault();
    setSavingPricing(true);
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
        notifyError(body.message ?? 'Failed to save pricing configuration.');
        return;
      }
      setOffer(body);
      if (body.marginSummary?.allVariantsMeetFloor) {
        notifySuccess('Saved retail pricing — all variants meet the margin floor.');
      } else {
        notifyWarning(
          'Saved retail pricing — warning: one or more variants are below the margin floor.',
        );
      }
    } finally {
      setSavingPricing(false);
    }
  }

  async function handleInlineArtworkUpload(file: File | null) {
    if (!file) return;
    setUploadingArtwork(true);
    setError(null);
    setFeedback(null);
    try {
      const form = new FormData();
      form.set('title', file.name.replace(/\.[^.]+$/, '') || 'Offer Artwork');
      form.set('file', file);

      const res = await fetch('/api/creative/artwork-packages', {
        method: 'POST',
        headers: {
          'idempotency-key': `offer-art-${crypto.randomUUID()}`,
        },
        body: form,
      });
      const body = (await res.json().catch(() => ({}))) as ArtworkPackageDto & {
        message?: string;
      };
      if (!res.ok) {
        notifyError(body.message ?? 'Artwork upload failed pre-flight validation.');
        return;
      }
      setArtworks((prev) => [body, ...prev]);
      setSelectedArtworkId(body.id);
      notifySuccess(`Uploaded artwork "${body.title}" (${body.widthPx}×${body.heightPx} px).`);
    } finally {
      setUploadingArtwork(false);
    }
  }

  async function handleGenerateMockups() {
    if (!selectedArtworkId || !activeProfile) {
      notifyError('Select an artwork package and print profile first.');
      return;
    }

    const chosenColors =
      selectedStudioColorHexes.length > 0
        ? uniqueColors.filter((c) => selectedStudioColorHexes.includes(c.colorHex))
        : uniqueColors.slice(0, 36);

    if (chosenColors.length === 0) {
      notifyError('Select at least one colorway to render studio mockups.');
      return;
    }

    const aiCount =
      selectedAiPresets.length > 0
        ? Math.min(4, Math.max(1, selectedAiHeroColors.length) * selectedAiPresets.length)
        : 0;
    const expectedTotal = chosenColors.length + aiCount;

    setRenderingMockups(true);
    setRenderProgress({
      jobId: 'starting',
      status: 'PENDING',
      expectedTotal,
      completedCount: 0,
      failedCount: 0,
      failedItems: [],
    });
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
                ...(matchedZone?.specProvenance
                  ? { specProvenance: matchedZone.specProvenance }
                  : {}),
                ...(matchedZone?.visualCalibration
                  ? { visualCalibration: matchedZone.visualCalibration }
                  : {}),
              }
            : {}),
          colors: chosenColors.slice(0, 36).map((c) => {
            const resolved = blankReadiness?.colorResolutions.find(
              (r) =>
                (r.colorSlug && r.colorSlug === c.colorSlug) ||
                r.colorHex.toLowerCase() === c.colorHex.toLowerCase(),
            );
            return {
              colorHex: c.colorHex,
              label: c.label,
              colorName: c.colorName,
              colorSlug: c.colorSlug,
              textilePattern: resolved?.inferredPattern ?? c.textilePattern,
              ...(c.patternSubtype ? { patternSubtype: c.patternSubtype } : {}),
              ...(c.contrastSpec ? { contrastSpec: c.contrastSpec } : {}),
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
        notifyError(job.message ?? 'Failed to start mockup render job.');
        return;
      }

      let currentJob = job;
      setRenderProgress({
        jobId: currentJob.jobId,
        status: currentJob.status,
        expectedTotal,
        completedCount: currentJob.items.filter((i) => i.outcome === 'CREATED').length,
        failedCount: currentJob.items.filter((i) => i.outcome === 'FAILED').length,
        failedItems: currentJob.items.filter((i) => i.outcome === 'FAILED'),
      });

      for (
        let i = 0;
        i < 180 && (currentJob.status === 'PENDING' || currentJob.status === 'RUNNING');
        i++
      ) {
        await new Promise((r) => setTimeout(r, 500));
        const poll = await fetch(
          `/api/creative/mockup-jobs/${encodeURIComponent(currentJob.jobId)}`,
          { cache: 'no-store' },
        );
        if (poll.ok) {
          currentJob = (await poll.json()) as MockupRenderJobDto;
          setRenderProgress({
            jobId: currentJob.jobId,
            status: currentJob.status,
            expectedTotal,
            completedCount: currentJob.items.filter((item) => item.outcome === 'CREATED').length,
            failedCount: currentJob.items.filter((item) => item.outcome === 'FAILED').length,
            failedItems: currentJob.items.filter((item) => item.outcome === 'FAILED'),
          });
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

      const createdCount = currentJob.items.filter((i) => i.outcome === 'CREATED').length;
      const failedItems = currentJob.items.filter((i) => i.outcome === 'FAILED');

      if (currentJob.status === 'COMPLETED') {
        notifySuccess(
          `Mockup render completed: ${createdCount} image${createdCount === 1 ? '' : 's'} ready.`,
        );
      } else if (currentJob.status === 'PARTIAL_SUCCESS') {
        const firstReason = failedItems[0]?.errorMessage ?? 'One or more renders failed.';
        notifyWarning(
          `Rendered ${createdCount} mockup(s), but ${failedItems.length} failed (${firstReason}).`,
        );
      } else if (currentJob.status === 'FAILED') {
        const firstReason = failedItems[0]?.errorMessage ?? 'All mockup renders failed.';
        notifyError(`Mockup render failed: ${firstReason}`);
      } else {
        notifyWarning(
          `Render job is still ${currentJob.status} (${createdCount} created so far). Refresh in a few seconds if additional images are still processing.`,
        );
      }
    } finally {
      setRenderingMockups(false);
    }
  }

  async function persistCreativeBinding(nextPrimaryId: string | null, successMessage: string) {
    const artwork = artworks.find((a) => a.id === selectedArtworkId);
    if (!artwork || !activeProfile) {
      notifyError('Select a validated artwork package and print profile.');
      return;
    }

    setSavingCreative(true);
    setError(null);
    setFeedback(null);
    try {
      const mockupIds = mockups.map((m) => m.id);
      const chosenPrimary =
        nextPrimaryId && mockupIds.includes(nextPrimaryId)
          ? nextPrimaryId
          : (mockupIds[0] ?? null);

      const nextPlacement: OfferPlacementBindingDto = {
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
        notifyError(body.message ?? 'Failed to save creative binding.');
        return;
      }
      setOffer(body);
      setPrimaryMockupId(chosenPrimary);
      notifySuccess(successMessage);
    } finally {
      setSavingCreative(false);
    }
  }

  async function handleSaveCreativeBinding() {
    await persistCreativeBinding(
      primaryMockupId,
      'Saved artwork placement & mockup binding to offer.',
    );
  }

  async function handleSetPrimaryMockup(mockupId: string) {
    setPrimaryMockupId(mockupId);
    // If creative binding is already saved and artwork/profile are selected, auto-persist immediately
    if (offer.creativeBinding && selectedArtworkId && activeProfile) {
      setSavingPrimary(true);
      try {
        const mockupIds = mockups.map((m) => m.id);
        const res = await fetch(
          `/api/merchandising/offers/${encodeURIComponent(offer.id)}/creative`,
          {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              placements: offer.creativeBinding.placements,
              mockupAssetIds: mockupIds.length > 0 ? mockupIds : offer.creativeBinding.mockupAssetIds,
              primaryMockupAssetId: mockupId,
            }),
          },
        );
        if (res.ok) {
          const body = (await res.json()) as ProductOfferDto;
          setOffer(body);
          notifySuccess('Updated primary mockup on offer.');
        }
      } finally {
        setSavingPrimary(false);
      }
    } else {
      setToast({
        kind: 'success',
        message: 'Selected primary mockup. Click "Save Creative Binding" to persist.',
      });
    }
  }

  async function handleRemoveBoundPlacement(placementToRemove: PrintPlacement) {
    if (!offer.creativeBinding || offer.creativeBinding.placements.length <= 1) return;
    const remaining = offer.creativeBinding.placements.filter(
      (p) => p.placement !== placementToRemove,
    );
    if (remaining.length === 0) return;

    setSavingCreative(true);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}/creative`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            placements: remaining,
            mockupAssetIds: offer.creativeBinding.mockupAssetIds,
            primaryMockupAssetId: offer.creativeBinding.primaryMockupAssetId,
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as ProductOfferDto & {
        message?: string;
      };
      if (!res.ok) {
        notifyError(body.message ?? 'Failed to remove placement.');
        return;
      }
      setOffer(body);
      notifySuccess(`Removed ${placementDisplayName(placementToRemove)} placement.`);
    } finally {
      setSavingCreative(false);
    }
  }

  async function handleDeleteMockup(mockupId: string) {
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

      const nextMockups = mockups.filter((m) => m.id !== mockupId);
      setMockups(nextMockups);
      setConfirmDeleteMockupId(null);

      const nextPrimary =
        primaryMockupId === mockupId ? (nextMockups[0]?.id ?? null) : primaryMockupId;
      setPrimaryMockupId(nextPrimary);

      // Adjust lightbox index if deleting inside lightbox
      if (lightboxState) {
        if (nextMockups.length === 0) {
          setLightboxState(null);
        } else if (lightboxState.index >= nextMockups.length) {
          setLightboxState({ ...lightboxState, index: nextMockups.length - 1 });
        }
      }

      // Keep saved creativeBinding synchronized if it referenced the deleted asset
      if (
        offer.creativeBinding &&
        (offer.creativeBinding.mockupAssetIds.includes(mockupId) ||
          offer.creativeBinding.primaryMockupAssetId === mockupId)
      ) {
        await fetch(`/api/merchandising/offers/${encodeURIComponent(offer.id)}/creative`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            placements: offer.creativeBinding.placements,
            mockupAssetIds: nextMockups.map((m) => m.id),
            primaryMockupAssetId: nextPrimary,
          }),
        })
          .then(async (syncRes) => {
            if (syncRes.ok) {
              setOffer((await syncRes.json()) as ProductOfferDto);
            }
          })
          .catch(() => null);
      }

      notifySuccess('Deleted mockup image.');
    } finally {
      setDeletingMockupId(null);
    }
  }

  async function handleTransitionStatus(nextStatus: 'DRAFT' | 'READY_FOR_REVIEW') {
    setTransitioningStatus(true);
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
        notifyError(body.message ?? 'Cannot update offer status.');
        return;
      }
      setOffer(body);
      notifySuccess(
        body.status === 'READY_FOR_REVIEW'
          ? 'Offer marked READY_FOR_REVIEW for Stage 3 HITL.'
          : 'Offer returned to DRAFT.',
      );
    } finally {
      setTransitioningStatus(false);
    }
  }

  async function handleDelete() {
    setDeletingOffer(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/merchandising/offers/${encodeURIComponent(offer.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        notifyError('Failed to delete offer.');
        return;
      }
      setDeleteOfferModalOpen(false);
      router.push('/offers');
      router.refresh();
    } finally {
      setDeletingOffer(false);
    }
  }

  function handleApplyTargetMarginPreset(targetBps: number) {
    if (targetBps === 3500) {
      setMinMarginPct('35');
    }
    const feeBps = Math.max(0, Math.min(5000, Math.round(Number(channelFeePct) * 100)));
    const fixedCents = Math.max(0, Math.round(Number(fixedFeeDollars) * 100));
    const shipCents = Math.max(0, Math.round(Number(shippingDollars) * 100));
    const denom = Math.max(0.05, 1 - targetBps / 10000 - feeBps / 10000);

    if (strategy === 'UNIFORM') {
      const maxBase = offer.variants.reduce((m, v) => Math.max(m, v.unitCostCents), 0);
      const cents = Math.max(1, Math.ceil((maxBase + shipCents + fixedCents) / denom));
      setUniformDollars((cents / 100).toFixed(2));
    } else {
      const next: Record<string, string> = {};
      for (const v of offer.variants) {
        const cents = Math.max(1, Math.ceil((v.unitCostCents + shipCents + fixedCents) / denom));
        next[v.externalProductUid] = (cents / 100).toFixed(2);
      }
      setVariantDollars(next);
    }
  }

  function handleApplyUniformPrice(cents: number) {
    setStrategy('UNIFORM');
    setUniformDollars((cents / 100).toFixed(2));
  }

  function handleAutoPricePerVariant(charm: boolean) {
    setStrategy('PER_VARIANT');
    const next: Record<string, string> = {};
    for (const v of offer.variants) {
      const minCents = computeMinRetailCentsForMarginFloor({
        unitCostCents: v.unitCostCents,
        estimatedShippingCents: draftPricingConfig.estimatedShippingCents,
        channelFeeBps: draftPricingConfig.channelFeeBps,
        fixedChannelFeeCents: draftPricingConfig.fixedChannelFeeCents,
        targetMinMarginBps: draftPricingConfig.targetMinMarginBps,
      });
      const finalCents = charm ? roundUpToCharmPriceCents(minCents) : minCents;
      next[v.externalProductUid] = (finalCents / 100).toFixed(2);
    }
    setVariantDollars(next);
  }

  const baseCostRange = useMemo(() => {
    const costs = offer.variants.map((v) => v.unitCostCents);
    const min = Math.min(...costs);
    const max = Math.max(...costs);
    return min === max
      ? formatMoney(min, offer.currency)
      : `${formatMoney(min, offer.currency)} – ${formatMoney(max, offer.currency)}`;
  }, [offer.variants, offer.currency]);

  const liveRetailRange = useMemo(() => {
    if (!liveMarginSummary || liveMarginSummary.variants.length === 0) return null;
    const prices = liveMarginSummary.variants.map((v) => v.retailPriceCents);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max
      ? formatMoney(min, offer.currency)
      : `${formatMoney(min, offer.currency)} – ${formatMoney(max, offer.currency)}`;
  }, [liveMarginSummary, offer.currency]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="space-y-4 border-b border-slate-800 pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <Link
              href="/offers"
              className="text-xs font-medium text-emerald-400 hover:underline"
            >
              &larr; Back to Offers &amp; Bundles
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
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
              <span
                data-testid="offer-publishing-eligibility-badge"
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${eligibilityBadge.className}`}
              >
                {eligibilityBadge.label}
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
              {isGuidedAiReady ? (
                <span
                  data-testid="offer-guided-ai-badge"
                  className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300"
                >
                  Guided AI Ready &middot; {initialTemplate?.referencePhotoIds?.length ?? 0} photo(s) &middot;{' '}
                  {initialTemplate?.printSpecIds?.length ?? 0} guide(s)
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-400">
              {offer.familyName} &bull; {offer.provider.toUpperCase()} &bull;{' '}
              <code>{offer.catalogUid}</code> &bull; Market:{' '}
              <strong className="text-slate-200">
                {offer.country}/{offer.currency}
              </strong>
              {offer.printPlacementLabel ? ` · ${offer.printPlacementLabel}` : ''} &bull;{' '}
              <span className="text-slate-400">Supplier costs synced {lastPriceSyncLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={liveDetailHref}
              title="Open raw supplier family to create a separate offer with a different variant selection"
              className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/60"
            >
              Configure Another Variant Set &rarr;
            </Link>
            {canOperate ? (
              <>
                <button
                  type="button"
                  disabled={refreshingPrices}
                  onClick={() => void handleRefreshPrices()}
                  className="rounded-md border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:border-emerald-500/60 disabled:opacity-50"
                >
                  {refreshingPrices ? 'Refreshing...' : 'Refresh Prices'}
                </button>
                <button
                  type="button"
                  disabled={deletingOffer}
                  onClick={() => setDeleteOfferModalOpen(true)}
                  className="rounded-md border border-rose-800/70 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
                >
                  Delete Offer
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Inline Offer Rename Strip */}
        {canOperate ? (
          <form
            onSubmit={(e) => void handleRename(e)}
            className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-800/90 bg-slate-900/50 px-3.5 py-2.5"
          >
            <label className="min-w-[240px] flex-1 text-[11px] font-medium text-slate-400">
              <span className="flex items-center gap-2">
                <span>Offer Title</span>
                {isTitleDirty ? (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                    Unsaved
                  </span>
                ) : null}
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={savingName || !title.trim()}
              className="rounded-md border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:border-emerald-500/60 disabled:opacity-50"
            >
              {savingName ? 'Saving...' : 'Save Name'}
            </button>
          </form>
        ) : (
          <div className="rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-2.5 text-xs text-slate-400">
            Read-only viewer mode: switch to an operator or admin account to edit pricing, generate mockups, or publish offers.
          </div>
        )}
      </header>

      {/* Readiness Checklist Strip */}
      <section
        aria-label="Offer readiness checklist"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a
            href="#section-variants"
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-200 transition hover:border-emerald-400"
          >
            <span>✓</span>
            <span>
              1. Variants ({offer.variants.length})
            </span>
          </a>

          <a
            href="#section-pricing"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 transition ${
              pricingSavedAndHealthy && !isPricingDirty
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:border-amber-400'
            }`}
          >
            <span>{pricingSavedAndHealthy && !isPricingDirty ? '✓' : '!'}</span>
            <span>
              2. Pricing &amp; Margin{' '}
              {!offer.pricing
                ? '(Not saved)'
                : isPricingDirty
                  ? '(Unsaved edits)'
                  : pricingSavedAndHealthy
                    ? `(${(offer.marginSummary!.minMarginBps / 100).toFixed(1)}% min)`
                    : '(Below floor)'}
            </span>
          </a>

          <a
            href="#section-creative"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 transition ${
              creativeSavedAndComplete && !isCreativeDirty
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:border-emerald-400'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:border-amber-400'
            }`}
          >
            <span>{creativeSavedAndComplete && !isCreativeDirty ? '✓' : '!'}</span>
            <span>
              3. Artwork &amp; Mockups{' '}
              {!offer.creativeBinding
                ? mockups.length > 0
                  ? `(${mockups.length} rendered · Unbound)`
                  : '(Pending)'
                : isCreativeDirty
                  ? '(Unsaved edits)'
                  : `(${offer.creativeBinding.mockupAssetIds.length} bound · Primary set)`}
            </span>
          </a>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${eligibilityBadge.className}`}
          >
            <span>
              {publishingEligibility === 'BLOCKED'
                ? '✕'
                : publishingEligibility === 'SAMPLE_ONLY'
                  ? '!'
                  : '✓'}
            </span>
            <span>4. Print Spec ({eligibilityBadge.label})</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {offer.status === 'READY_FOR_REVIEW' ? (
            <span className="text-[11px] text-slate-400">
              Note: editing pricing, variants, or artwork returns status to Draft.
            </span>
          ) : null}
          {canOperate ? (
            <button
              type="button"
              disabled={transitioningStatus}
              title={
                offer.status === 'READY_FOR_REVIEW'
                  ? 'Return this offer to Draft'
                  : allReadinessMet
                    ? 'Submit offer for Stage 3 review'
                    : `Remaining checks: ${readinessBlockers.join('; ')}`
              }
              onClick={() =>
                void handleTransitionStatus(
                  offer.status === 'READY_FOR_REVIEW' ? 'DRAFT' : 'READY_FOR_REVIEW',
                )
              }
              className={`rounded-md px-4 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                offer.status === 'READY_FOR_REVIEW'
                  ? 'border border-amber-500/50 bg-amber-950/50 text-amber-200 hover:bg-amber-900/50'
                  : allReadinessMet
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'border border-amber-500/50 bg-amber-950/40 text-amber-200 hover:bg-amber-900/50'
              }`}
            >
              {transitioningStatus
                ? 'Updating...'
                : offer.status === 'READY_FOR_REVIEW'
                  ? 'Return to Draft'
                  : 'Mark Ready for Review'}
            </button>
          ) : null}
        </div>
      </section>

      {publishingEligibility !== 'LIVE_READY' ||
      eligibilityWarnings.length > 0 ||
      offer.adminSpecOverride ? (
        <section
          data-testid="offer-eligibility-banner"
          className={`space-y-2 rounded-xl border p-4 text-xs ${
            publishingEligibility === 'BLOCKED'
              ? 'border-rose-700/60 bg-rose-950/35 text-rose-200'
              : publishingEligibility === 'SAMPLE_ONLY'
                ? 'border-amber-700/60 bg-amber-950/35 text-amber-200'
                : 'border-sky-700/50 bg-sky-950/25 text-sky-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              Print Spec Publishing Gate: {eligibilityBadge.label}
              {publishingEligibility === 'BLOCKED'
                ? ' — READY_FOR_REVIEW transitions are blocked until supplier guide or sample verification is recorded.'
                : publishingEligibility === 'SAMPLE_ONLY'
                  ? ' — Restricted to dry-run / sample orders until verified or admin-overridden.'
                  : ''}
            </p>
            {offer.productTemplateId ? (
              <Link
                href={`/product-templates/${encodeURIComponent(offer.productTemplateId)}`}
                className="font-medium underline hover:opacity-90"
              >
                Review / Verify Print Spec in Template ↗
              </Link>
            ) : null}
          </div>
          {offer.adminSpecOverride ? (
            <p className="text-[11px]">
              Admin Override ({offer.adminSpecOverride.riskTier}) approved by{' '}
              <strong>{offer.adminSpecOverride.approvedBy}</strong>: &ldquo;
              {offer.adminSpecOverride.reason}&rdquo;
            </p>
          ) : null}
          {eligibilityWarnings.length > 0 ? (
            <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
              {eligibilityWarnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/40 px-4 py-2.5 text-sm text-rose-200"
        >
          {error}
        </div>
      ) : null}

      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-700 bg-emerald-950/40 px-4 py-2.5 text-sm text-emerald-200"
        >
          {feedback}
        </div>
      ) : null}

      {/* Main 2-Column Merchandising Workbench */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left Main Workspace */}
        <div className="space-y-6 lg:col-span-8">
          {/* Section 1: Retail Pricing & Profit Margins */}
          <section
            id="section-pricing"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-white">
                    1. Retail Pricing &amp; Profit Margins
                  </h2>
                  {isPricingDirty ? (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      {offer.pricing ? 'Unsaved changes' : 'Not saved yet'}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Set retail pricing and confirm every variant clears your target gross margin floor after supplier cost, shipping, and channel fees.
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
                  Saved Min Margin: {(offer.marginSummary.minMarginBps / 100).toFixed(1)}% (Floor:{' '}
                  {(offer.marginSummary.targetMinMarginBps / 100).toFixed(1)}%)
                </span>
              ) : null}
            </div>

            {/* Live Instant Margin Simulator Banner */}
            {liveMarginSummary ? (
              <div className="mt-4 space-y-3 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-200">Live Margin Preview:</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        liveMarginSummary.allVariantsMeetFloor
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {(liveMarginSummary.minMarginBps / 100).toFixed(1)}% –{' '}
                      {(liveMarginSummary.maxMarginBps / 100).toFixed(1)}%
                    </span>
                    <span className="text-slate-400">
                      {liveMarginSummary.allVariantsMeetFloor
                        ? 'All variants meet target floor'
                        : `${belowFloorCount} of ${liveMarginSummary.variants.length} variant(s) below ${(liveMarginSummary.targetMinMarginBps / 100).toFixed(1)}% floor`}
                    </span>
                  </div>
                  <span className="text-slate-300">
                    Net profit:{' '}
                    <strong
                      className={
                        liveMarginSummary.minNetProfitCents >= 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }
                    >
                      {formatMoney(liveMarginSummary.minNetProfitCents, offer.currency)}
                    </strong>
                    {liveMarginSummary.minNetProfitCents !== liveMarginSummary.maxNetProfitCents
                      ? ` – ${formatMoney(liveMarginSummary.maxNetProfitCents, offer.currency)}`
                      : ''}
                  </span>
                </div>

                {/* Stacked Unit Economics Bar for Worst-Case Variant */}
                {worstCaseVariantMargin && worstCaseVariantMargin.retailPriceCents > 0 ? (
                  <div className="space-y-1">
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        title={`Base cost: ${formatMoney(worstCaseVariantMargin.unitCostCents, offer.currency)}`}
                        className="bg-slate-400"
                        style={{
                          width: `${Math.min(100, (worstCaseVariantMargin.unitCostCents / worstCaseVariantMargin.retailPriceCents) * 100)}%`,
                        }}
                      />
                      <div
                        title={`Shipping: ${formatMoney(worstCaseVariantMargin.estimatedShippingCents, offer.currency)}`}
                        className="bg-sky-400"
                        style={{
                          width: `${Math.min(100, (worstCaseVariantMargin.estimatedShippingCents / worstCaseVariantMargin.retailPriceCents) * 100)}%`,
                        }}
                      />
                      <div
                        title={`Channel fees: ${formatMoney(worstCaseVariantMargin.channelFeeCents, offer.currency)}`}
                        className="bg-amber-400"
                        style={{
                          width: `${Math.min(100, (worstCaseVariantMargin.channelFeeCents / worstCaseVariantMargin.retailPriceCents) * 100)}%`,
                        }}
                      />
                      {worstCaseVariantMargin.netProfitCents > 0 ? (
                        <div
                          title={`Net profit: ${formatMoney(worstCaseVariantMargin.netProfitCents, offer.currency)}`}
                          className={
                            worstCaseVariantMargin.meetsFloor ? 'bg-emerald-500' : 'bg-rose-500'
                          }
                          style={{
                            width: `${Math.min(100, (worstCaseVariantMargin.netProfitCents / worstCaseVariantMargin.retailPriceCents) * 100)}%`,
                          }}
                        />
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-3 text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-slate-400" />
                        Base Cost ({formatMoney(worstCaseVariantMargin.unitCostCents, offer.currency)})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-sky-400" />
                        Shipping ({formatMoney(worstCaseVariantMargin.estimatedShippingCents, offer.currency)})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-amber-400" />
                        Channel Fees ({formatMoney(worstCaseVariantMargin.channelFeeCents, offer.currency)})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            worstCaseVariantMargin.meetsFloor ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                        Net Profit ({formatMoney(worstCaseVariantMargin.netProfitCents, offer.currency)})
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Pricing Form + Sticky Unit Economics Receipt */}
            <div className="mt-4 grid items-start gap-5 lg:grid-cols-12">
              <form
                onSubmit={(e) => void handleSavePricing(e)}
                className="space-y-4 lg:col-span-7"
              >
              {/* Primary Merchandising Levers */}
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs text-slate-300">
                  Pricing Strategy
                  <select
                    disabled={!canOperate}
                    value={strategy}
                    onChange={(e) => setStrategy(e.target.value as OfferPricingStrategy)}
                    className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="UNIFORM">Uniform Retail Price</option>
                    <option value="PER_VARIANT">Per-Variant Retail Price</option>
                  </select>
                </label>

                {strategy === 'UNIFORM' ? (
                  <label className="text-xs text-slate-300">
                    Uniform Retail ({offer.currency})
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      disabled={!canOperate}
                      value={uniformDollars}
                      onChange={(e) => setUniformDollars(e.target.value)}
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                    />
                  </label>
                ) : (
                  <div className="flex flex-col justify-end text-xs text-slate-400">
                    <span className="rounded border border-slate-800 bg-slate-950/70 px-2.5 py-2">
                      Per-variant inputs below ({offer.variants.length} SKUs)
                    </span>
                  </div>
                )}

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
                    aria-label="Minimum margin percent"
                    className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                  />
                </label>
              </div>

              {/* Quick Pricing Helpers */}
              {canOperate ? (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-slate-400">Quick Auto-Price:</span>
                  {strategy === 'UNIFORM' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleApplyUniformPrice(uniformFloorCents)}
                        className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-200 hover:border-emerald-500"
                      >
                        Set to Floor ({formatMoney(uniformFloorCents, offer.currency)})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyUniformPrice(uniformCharmCents)}
                        className="rounded-md border border-emerald-700/70 bg-emerald-950/40 px-2.5 py-1 font-medium text-emerald-300 hover:border-emerald-500"
                      >
                        Charm .99 ({formatMoney(uniformCharmCents, offer.currency)})
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAutoPricePerVariant(false)}
                        className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-slate-200 hover:border-emerald-500"
                      >
                        Auto-Price All to Floor
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAutoPricePerVariant(true)}
                        className="rounded-md border border-emerald-700/70 bg-emerald-950/40 px-2.5 py-1 font-medium text-emerald-300 hover:border-emerald-500"
                      >
                        Auto-Price All (.99)
                      </button>
                    </>
                  )}
                </div>
              ) : null}

              {/* Cost & Fee Assumptions */}
              <div className="grid gap-3 rounded-lg border border-slate-800/80 bg-slate-950/40 p-3 sm:grid-cols-3">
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
                  Fixed Fee ({offer.currency})
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={!canOperate}
                    value={fixedFeeDollars}
                    onChange={(e) => setFixedFeeDollars(e.target.value)}
                    aria-label="Fixed channel fee"
                    className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </label>
              </div>

              {strategy === 'PER_VARIANT' ? (
                <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                  {offer.variants.map((v) => {
                    const retailCents = Math.max(
                      1,
                      Math.round(Number(variantDollars[v.externalProductUid] ?? '0') * 100),
                    );
                    const liveM = computeLiveVariantMargin({
                      externalProductUid: v.externalProductUid,
                      retailPriceCents: retailCents,
                      unitCostCents: v.unitCostCents,
                      estimatedShippingCents: draftPricingConfig.estimatedShippingCents,
                      channelFeeBps: draftPricingConfig.channelFeeBps,
                      fixedChannelFeeCents: draftPricingConfig.fixedChannelFeeCents,
                      targetMinMarginBps: draftPricingConfig.targetMinMarginBps,
                    });
                    return (
                      <div
                        key={v.externalProductUid}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-slate-600"
                            style={{ backgroundColor: resolveSwatchHex(v.title, v.colorHex) }}
                          />
                          <span className="truncate font-medium text-white">{v.title}</span>
                          <span className="text-[11px] text-slate-400">
                            Cost: {formatMoney(v.unitCostCents, v.currency)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              liveM.meetsFloor
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {(liveM.grossMarginBps / 100).toFixed(1)}%
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            aria-label={`Retail price for ${v.title}`}
                            disabled={!canOperate}
                            value={variantDollars[v.externalProductUid] ?? '34.99'}
                            onChange={(e) =>
                              setVariantDollars((prev) => ({
                                ...prev,
                                [v.externalProductUid]: e.target.value,
                              }))
                            }
                            className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-right text-xs text-white"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {canOperate ? (
                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingPricing}
                    className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {savingPricing ? 'Saving Pricing...' : 'Save Retail Pricing'}
                  </button>
                </div>
              ) : null}
              </form>

              <div className="lg:sticky lg:top-20 lg:col-span-5">
                <StickyMarginReceiptCard
                  currency={offer.currency}
                  strategy={strategy}
                  worstCaseVariant={
                    worstCaseVariantMargin
                      ? ({
                          title:
                            offer.variants.find(
                              (v) =>
                                v.externalProductUid ===
                                worstCaseVariantMargin.externalProductUid,
                            )?.title ?? worstCaseVariantMargin.externalProductUid,
                          retailPriceCents: worstCaseVariantMargin.retailPriceCents,
                          unitCostCents: worstCaseVariantMargin.unitCostCents,
                          estimatedShippingCents: worstCaseVariantMargin.estimatedShippingCents,
                          channelFeeCents: worstCaseVariantMargin.channelFeeCents,
                          netProfitCents: worstCaseVariantMargin.netProfitCents,
                          grossMarginBps: worstCaseVariantMargin.grossMarginBps,
                          meetsFloor: worstCaseVariantMargin.meetsFloor,
                        } satisfies WorstCaseReceiptMetrics)
                      : null
                  }
                  minMarginBps={liveMarginSummary?.minMarginBps ?? 0}
                  maxMarginBps={liveMarginSummary?.maxMarginBps ?? 0}
                  targetMinMarginBps={draftPricingConfig.targetMinMarginBps}
                  belowFloorCount={belowFloorCount}
                  totalVariants={offer.variants.length}
                  channelFeeBps={draftPricingConfig.channelFeeBps}
                  fixedChannelFeeCents={draftPricingConfig.fixedChannelFeeCents}
                  canOperate={canOperate}
                  onApplyTargetMarginPreset={handleApplyTargetMarginPreset}
                />
              </div>
            </div>
          </section>

          {/* Section 2: Artwork Placement & Hybrid Mockup Studio */}
          <section
            id="section-creative"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-white">
                    2. Artwork Placement &amp; Mockup Studio
                  </h2>
                  {isCreativeDirty ? (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      {offer.creativeBinding ? 'Unsaved changes' : 'Not bound yet'}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Choose or upload print artwork, generate studio &amp; AI lifestyle mockups, and inspect full-resolution previews before binding.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canOperate ? (
                  <label className="cursor-pointer rounded-md border border-emerald-700/70 bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:border-emerald-500">
                    <span>
                      {uploadingArtwork ? 'Uploading Artwork...' : '+ Upload New Artwork'}
                    </span>
                    <input
                      type="file"
                      data-testid="offer-inline-artwork-upload"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingArtwork}
                      onChange={(e) => {
                        void handleInlineArtworkUpload(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                ) : null}
                <Link
                  href="/studio"
                  className="text-xs font-medium text-emerald-400 hover:underline"
                >
                  Artwork Library &rarr;
                </Link>
              </div>
            </div>

            {/* Bound Placements Strip */}
            {offer.creativeBinding && offer.creativeBinding.placements.length > 0 ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-xs">
                <span className="text-[11px] font-medium text-slate-400">Saved Placements:</span>
                {offer.creativeBinding.placements.map((pl) => {
                  const artName =
                    artworks.find((a) => a.id === pl.artworkPackageId)?.title ?? 'Artwork';
                  return (
                    <span
                      key={pl.placement}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-200"
                    >
                      <span>
                        <strong>{placementDisplayName(pl.placement)}</strong>: {artName}
                      </span>
                      {canOperate && offer.creativeBinding!.placements.length > 1 ? (
                        <button
                          type="button"
                          aria-label={`Remove ${placementDisplayName(pl.placement)} placement`}
                          onClick={() => void handleRemoveBoundPlacement(pl.placement)}
                          className="text-emerald-300 hover:text-rose-300"
                        >
                          &times;
                        </button>
                      ) : null}
                    </span>
                  );
                })}
              </div>
            ) : null}

            {/* Artwork + Print Profile Selection with Visual Preview */}
            <div className="mt-4 grid gap-4 md:grid-cols-12">
              <div className="space-y-3 md:col-span-8">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-slate-300">
                    Artwork Package
                    <select
                      disabled={!canOperate}
                      value={selectedArtworkId}
                      onChange={(e) => setSelectedArtworkId(e.target.value)}
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="">Select artwork...</option>
                      {artworks.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} ({a.widthPx}x{a.heightPx})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs text-slate-300">
                    Print Profile
                    <select
                      disabled={!canOperate}
                      value={selectedProfileId}
                      onChange={(e) => setSelectedProfileId(e.target.value)}
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="">Select profile...</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Collapsible 2D Offset Adjustments */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedOffsets((prev) => !prev)}
                    className="text-[11px] font-medium text-slate-400 hover:text-slate-200"
                  >
                    {showAdvancedOffsets ? 'Hide' : 'Show'} advanced 2D placement offsets (X: {xOffsetPx}px, Y: {yOffsetPx}px, Scale: {scale}x)
                  </button>
                  {showAdvancedOffsets ? (
                    <div className="mt-2 grid gap-3 rounded-lg border border-slate-800 bg-slate-950/50 p-3 sm:grid-cols-3">
                      <label className="text-xs text-slate-400">
                        X Offset (px)
                        <input
                          type="number"
                          disabled={!canOperate}
                          value={xOffsetPx}
                          onChange={(e) => setXOffsetPx(Number(e.target.value) || 0)}
                          aria-label="X offset px"
                          className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                        />
                      </label>
                      <label className="text-xs text-slate-400">
                        Y Offset (px)
                        <input
                          type="number"
                          disabled={!canOperate}
                          value={yOffsetPx}
                          onChange={(e) => setYOffsetPx(Number(e.target.value) || 0)}
                          aria-label="Y offset px"
                          className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                        />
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
                          className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Live Artwork Thumbnail Preview Card */}
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs md:col-span-4">
                {selectedArtwork ? (
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-700"
                      style={{
                        backgroundColor: '#e2e8f0',
                        backgroundImage:
                          'repeating-conic-gradient(#cbd5e1 0% 25%, #f8fafc 0% 50%)',
                        backgroundSize: '12px 12px',
                      }}
                    >
                      <img
                        src={`/api/creative/artwork-packages/${encodeURIComponent(selectedArtwork.id)}/thumbnail`}
                        alt={selectedArtwork.title}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-semibold text-white" title={selectedArtwork.title}>
                        {selectedArtwork.title}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {selectedArtwork.widthPx} &times; {selectedArtwork.heightPx} px
                      </p>
                      <span
                        className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          selectedArtwork.hasAlpha
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {selectedArtwork.hasAlpha ? 'Transparent Alpha' : 'Opaque Background'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex h-20 items-center justify-center text-[11px] text-slate-500">
                    Select or upload an artwork to preview
                  </div>
                )}
              </div>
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
                      Placement: <code>{activeProfile.defaultFileType}</code>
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

            {/* Smart Guided AI Mode Banner vs Legacy Blank Textile Readiness */}
            {isGuidedAiReady ? (
              <div className="mt-3 rounded-lg border border-emerald-700/40 bg-emerald-950/20 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Guided Multimodal AI Active
                    </span>
                    <span className="text-slate-200">
                      Using {initialTemplate?.referencePhotoIds?.length ?? 0} product reference
                      photo(s) and {initialTemplate?.printSpecIds?.length ?? 0} print guide(s) from{' '}
                      <strong>{initialTemplate?.title ?? 'Template'}</strong>.
                    </span>
                  </div>
                  {offer.productTemplateId ? (
                    <Link
                      href={`/product-templates/${encodeURIComponent(offer.productTemplateId)}`}
                      className="text-[11px] font-medium text-emerald-300 hover:underline"
                    >
                      Edit Template Assets &rarr;
                    </Link>
                  ) : null}
                </div>
                {initialTemplate?.printZones.find((pz) => pz.placement === activeProfile?.placement)
                  ?.placementNotes ? (
                  <p className="mt-1.5 text-[11px] text-slate-300">
                    Placement Notes:{' '}
                    <span className="text-slate-400">
                      {
                        initialTemplate.printZones.find(
                          (pz) => pz.placement === activeProfile?.placement,
                        )?.placementNotes
                      }
                    </span>
                  </p>
                ) : null}
              </div>
            ) : blankReadiness ? (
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

            {/* Selective Studio Colorways Picker */}
            {uniqueColors.length > 1 ? (
              <div className="mt-3 space-y-2 rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-300">
                    Colorways to Render ({selectedStudioColorHexes.length} of{' '}
                    {Math.min(36, uniqueColors.length)})
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <button
                      type="button"
                      disabled={!canOperate}
                      onClick={() =>
                        setSelectedStudioColorHexes(
                          uniqueColors.slice(0, 36).map((c) => c.colorHex),
                        )
                      }
                      className="text-emerald-400 hover:underline disabled:opacity-40"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      disabled={!canOperate}
                      onClick={() =>
                        setSelectedStudioColorHexes(
                          uniqueColors[0] ? [uniqueColors[0].colorHex] : [],
                        )
                      }
                      className="text-slate-300 hover:underline disabled:opacity-40"
                    >
                      1st Color Only (Quick Test)
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {uniqueColors.slice(0, 36).map((c) => {
                    const active = selectedStudioColorHexes.includes(c.colorHex);
                    return (
                      <button
                        key={`${c.colorSlug}-${c.colorHex}`}
                        type="button"
                        disabled={!canOperate}
                        onClick={() => {
                          setSelectedStudioColorHexes((prev) => {
                            if (prev.includes(c.colorHex)) {
                              return prev.length > 1
                                ? prev.filter((hex) => hex !== c.colorHex)
                                : prev;
                            }
                            return [...prev, c.colorHex];
                          });
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                          active
                            ? 'border-emerald-500 bg-emerald-950/60 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-slate-600"
                          style={
                            c.contrastSpec
                              ? {
                                  background: `linear-gradient(90deg, ${c.contrastSpec.bodyHex} 50%, ${c.contrastSpec.accentHex} 50%)`,
                                }
                              : { backgroundColor: c.colorHex }
                          }
                        />
                        <span>{c.colorName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Optional AI Lifestyle Scenes */}
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <span className="text-slate-400">Optional AI Lifestyle Scenes:</span>
              {AI_PRESETS.map((preset) => {
                const checked = selectedAiPresets.includes(preset.id);
                return (
                  <label
                    key={preset.id}
                    title={preset.hint}
                    className="inline-flex items-center gap-1.5"
                  >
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

            {selectedArtwork?.opaqueBackgroundWarning && activeProfile?.requireAlpha ? (
              <div className="mt-3 rounded-lg border border-amber-600/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                Heads up: this artwork has &gt;95% opaque pixels. On light or patterned DTG garments
                it will print as a full rectangular box unless background transparency is added.
              </div>
            ) : null}

            {/* Generate & Save Actions + Output Count Hint */}
            {canOperate ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={renderingMockups || !selectedArtworkId || !selectedProfileId}
                    onClick={() => void handleGenerateMockups()}
                    className="rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {renderingMockups ? 'Rendering Mockups...' : 'Generate Studio Mockups'}
                  </button>
                  <button
                    type="button"
                    disabled={savingCreative || !selectedArtworkId || !selectedProfileId}
                    onClick={() => void handleSaveCreativeBinding()}
                    className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {savingCreative ? 'Saving Binding...' : 'Save Creative Binding'}
                  </button>
                </div>
                <span className="text-[11px] text-slate-400">
                  Will render{' '}
                  {selectedStudioColorHexes.length || Math.min(36, uniqueColors.length)} studio
                  {selectedAiPresets.length > 0
                    ? ` + ${Math.min(4, Math.max(1, selectedAiHeroColors.length) * selectedAiPresets.length)} AI scene(s)`
                    : ''}{' '}
                  ({isGuidedAiReady ? 'Guided AI' : '2D Studio'})
                </span>
              </div>
            ) : null}

            {/* Live Render Progress Bar */}
            {renderingMockups && renderProgress ? (
              <div className="mt-4 space-y-2 rounded-lg border border-indigo-500/40 bg-indigo-950/25 p-3 text-xs">
                <div className="flex items-center justify-between text-indigo-200">
                  <span className="font-semibold">
                    Rendering mockups ({renderProgress.completedCount + renderProgress.failedCount}{' '}
                    / {renderProgress.expectedTotal})...
                  </span>
                  <span className="text-[11px] uppercase tracking-wider text-indigo-300">
                    {renderProgress.status}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-indigo-500 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          8,
                          ((renderProgress.completedCount + renderProgress.failedCount) /
                            Math.max(1, renderProgress.expectedTotal)) *
                            100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}

            {/* Failed / Partial Item Details after job finishes */}
            {!renderingMockups &&
            renderProgress &&
            renderProgress.failedItems.length > 0 ? (
              <div className="mt-3 rounded-lg border border-amber-600/50 bg-amber-950/30 p-3 text-xs text-amber-200">
                <p className="font-semibold">
                  {renderProgress.failedItems.length} render item(s) encountered errors:
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px]">
                  {renderProgress.failedItems.slice(0, 5).map((fi, idx) => (
                    <li key={`${fi.kind}-${fi.colorHex}-${idx}`}>
                      {fi.kind} ({fi.scenePreset ?? fi.colorHex}): {fi.errorMessage ?? 'Render failed'}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Upgraded Mockup Gallery with Full-Size Lightbox Triggers */}
            {mockups.length > 0 ? (
              <div className="mt-5 space-y-3 border-t border-slate-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'ALL', label: `All (${mockups.length})` },
                        { id: 'STUDIO_2D', label: `Studio (${studioMockupCount})` },
                        { id: 'AI_LIFESTYLE', label: `AI Lifestyle (${aiMockupCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setGalleryFilter(tab.id)}
                        className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                          galleryFilter === tab.id
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightboxState({ scope: 'all', index: 0 })}
                    className="text-xs font-medium text-sky-300 hover:underline"
                  >
                    Inspect All Full Size ({mockups.length}) &rarr;
                  </button>
                </div>

                <div
                  data-testid="offer-mockup-gallery"
                  className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
                >
                  {filteredMockups.map((m, idx) => {
                    const isPrimary = primaryMockupId === m.id;
                    const matchedColor = uniqueColors.find(
                      (c) => c.colorHex.toLowerCase() === m.colorHex.toLowerCase(),
                    );
                    const colorName = matchedColor?.colorName ?? m.colorHex;
                    const ext = m.mimeType.replace('image/', '') || 'webp';
                    const downloadName = `${slugifyFilename(offer.title)}-${slugifyFilename(colorName)}-${m.view}.${ext}`;
                    const imageUrl = `/api/creative/mockups/${encodeURIComponent(m.id)}/image`;

                    return (
                      <div
                        key={m.id}
                        data-testid="mockup-card"
                        className={`group flex flex-col justify-between rounded-xl border p-3 transition ${
                          isPrimary
                            ? 'border-emerald-500 bg-emerald-950/20 shadow-md'
                            : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                        }`}
                      >
                        {/* Clickable Full-Size Image Trigger */}
                        <div className="relative aspect-square overflow-hidden rounded-lg border border-slate-800 bg-slate-100">
                          <button
                            type="button"
                            data-testid="mockup-open-lightbox-btn"
                            aria-label={`View full size ${m.kind === 'AI_LIFESTYLE' ? m.scenePreset ?? 'AI' : colorName} mockup`}
                            onClick={() => setLightboxState({ scope: 'filtered', index: idx })}
                            className="relative block h-full w-full cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-emerald-400"
                          >
                            <img
                              src={imageUrl}
                              alt={`${m.kind} ${m.colorHex}`}
                              className="h-full w-full object-contain transition duration-200 group-hover:scale-[1.03]"
                            />
                            <span className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-max rounded-full bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow backdrop-blur transition group-hover:opacity-100">
                              ⤢ View Full Size
                            </span>
                          </button>

                          {/* Top Left Kind / Primary Pill */}
                          <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1">
                            {isPrimary ? (
                              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                                Primary ★
                              </span>
                            ) : null}
                            {m.kind === 'AI_LIFESTYLE' ? (
                              <span className="rounded-full bg-indigo-600/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                                AI Scene
                              </span>
                            ) : null}
                          </div>

                          {/* Top Right Resolution Badge */}
                          <span className="pointer-events-none absolute right-2 top-2 rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                            {m.widthPx}&times;{m.heightPx}
                          </span>
                        </div>

                        {/* Metadata & Card Actions */}
                        <div className="mt-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className="inline-flex min-w-0 items-center gap-1.5 font-medium text-white"
                              title={`${colorName} (${m.colorHex})`}
                            >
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
                            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">
                              {m.view}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                            <div className="flex items-center gap-1.5">
                              {canOperate ? (
                                <button
                                  type="button"
                                  disabled={savingPrimary}
                                  onClick={() => void handleSetPrimaryMockup(m.id)}
                                  className={`rounded px-2 py-0.5 font-medium transition ${
                                    isPrimary
                                      ? 'bg-emerald-600 text-white'
                                      : 'border border-slate-700 text-slate-300 hover:border-emerald-500 hover:text-white'
                                  }`}
                                >
                                  {isPrimary ? 'Primary' : 'Set Primary'}
                                </button>
                              ) : isPrimary ? (
                                <span className="font-semibold text-emerald-300">Primary</span>
                              ) : null}

                              <a
                                href={imageUrl}
                                download={downloadName}
                                className="rounded border border-slate-700 px-2 py-0.5 text-sky-300 hover:border-sky-500"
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
                                    onClick={() => void handleDeleteMockup(m.id)}
                                    className="rounded bg-rose-600 px-2 py-0.5 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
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
          </section>

          {/* Section 3: Selected Variants & Economics */}
          <section
            id="section-variants"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-white">
                  3. Selected Variants ({offer.variants.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Base unit cost (excl. shipping) · {offer.country}/{offer.currency} · Synced{' '}
                  {lastPriceSyncLabel}
                </p>
              </div>
              {offer.variants.length > 6 ? (
                <input
                  type="search"
                  value={variantFilter}
                  onChange={(e) => setVariantFilter(e.target.value)}
                  placeholder="Filter by color, size, or UID..."
                  className="rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500"
                />
              ) : null}
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3">Variant</th>
                    <th className="py-2 pr-3">Base Cost</th>
                    <th className="py-2 pr-3">Retail Price</th>
                    <th className="py-2 pr-3">Net Margin</th>
                    {canOperate ? <th className="py-2 text-right">Action</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredVariants.map((v) => {
                    const savedMargin = offer.marginSummary?.variants.find(
                      (m) => m.externalProductUid === v.externalProductUid,
                    );
                    const liveMargin = liveMarginSummary?.variants.find(
                      (m) => m.externalProductUid === v.externalProductUid,
                    );
                    const displayMargin = savedMargin ?? liveMargin;
                    const isPreviewOnly = !savedMargin && Boolean(liveMargin);
                    const { colorName, sizeName } = extractVariantDisplay(v);

                    return (
                      <tr key={v.externalProductUid}>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2 font-medium text-white">
                            <span
                              className="inline-block h-3 w-3 shrink-0 rounded-full border border-slate-600"
                              style={{
                                backgroundColor: resolveSwatchHex(v.title, v.colorHex),
                              }}
                            />
                            <span>{colorName}</span>
                            {sizeName ? (
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                                {sizeName}
                              </span>
                            ) : null}
                          </div>
                          <p
                            className="mt-0.5 max-w-md truncate pl-5 font-mono text-[10px] text-slate-500"
                            title={v.externalProductUid}
                          >
                            {v.externalProductUid}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-emerald-300">
                          {formatMoney(v.unitCostCents, v.currency)}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-200">
                          {displayMargin ? (
                            <span>
                              {formatMoney(displayMargin.retailPriceCents, v.currency)}
                              {isPreviewOnly ? (
                                <span className="ml-1 text-[10px] text-amber-400">(preview)</span>
                              ) : null}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          {displayMargin ? (
                            <span
                              className={
                                displayMargin.meetsFloor
                                  ? 'font-semibold text-emerald-300'
                                  : 'font-semibold text-rose-300'
                              }
                            >
                              {(displayMargin.grossMarginBps / 100).toFixed(1)}% (
                              {formatMoney(displayMargin.netProfitCents, v.currency)})
                              {isPreviewOnly ? (
                                <span className="ml-1 text-[10px] font-normal text-amber-400">
                                  unsaved
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="text-slate-500">Not priced</span>
                          )}
                        </td>
                        {canOperate ? (
                          <td className="py-2.5 text-right">
                            {confirmRemoveVariantUid === v.externalProductUid ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={removingVariantUid === v.externalProductUid}
                                  onClick={() => void handleRemoveVariant(v.externalProductUid)}
                                  className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                                >
                                  {removingVariantUid === v.externalProductUid ? '...' : 'Confirm?'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveVariantUid(null)}
                                  className="rounded border border-slate-700 px-1.5 py-0.5 text-[11px] text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={
                                  removingVariantUid !== null || offer.variants.length <= 1
                                }
                                onClick={() => setConfirmRemoveVariantUid(v.externalProductUid)}
                                title={
                                  offer.variants.length <= 1
                                    ? 'At least 1 variant must remain'
                                    : 'Remove variant from offer'
                                }
                                className="rounded border border-rose-800/60 px-2 py-0.5 text-[11px] text-rose-300 hover:bg-rose-950/40 disabled:opacity-40"
                              >
                                Remove
                              </button>
                            )}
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

        {/* Right Sticky Storefront Summary Card */}
        <aside className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/80 p-4 lg:sticky lg:top-6 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Offer Summary
            </span>
            <span className="text-[11px] text-slate-400">
              {offer.country} / {offer.currency}
            </span>
          </div>

          {primaryMockup ? (
            <button
              type="button"
              onClick={() => {
                const idx = mockups.findIndex((m) => m.id === primaryMockup.id);
                setLightboxState({ scope: 'all', index: Math.max(0, idx) });
              }}
              className="group relative block aspect-square w-full overflow-hidden rounded-lg border border-slate-700 bg-slate-100"
            >
              <img
                src={`/api/creative/mockups/${encodeURIComponent(primaryMockup.id)}/image`}
                alt={`${offer.title} primary mockup`}
                className="h-full w-full object-contain transition duration-200 group-hover:scale-[1.02]"
              />
              <span className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-max rounded-full bg-slate-950/80 px-3 py-1 text-[11px] font-semibold text-white opacity-0 shadow backdrop-blur transition group-hover:opacity-100">
                ⤢ Inspect Full Size
              </span>
            </button>
          ) : (
            <div className="flex aspect-square w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
              <p className="font-medium text-slate-300">No primary mockup yet</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Select an artwork and click &ldquo;Generate Studio Mockups&rdquo; to preview this offer.
              </p>
            </div>
          )}

          <div className="space-y-2 border-t border-slate-800 pt-3 text-xs">
            <p className="font-semibold text-white">{title.trim() || offer.title}</p>
            <div className="flex items-center justify-between text-slate-400">
              <span>Base Supplier Cost</span>
              <span className="font-medium text-slate-200">{baseCostRange}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Retail Price</span>
              <span className="font-semibold text-white">{liveRetailRange ?? 'Not set'}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Projected Margin</span>
              {liveMarginSummary ? (
                <span
                  className={`font-semibold ${
                    liveMarginSummary.allVariantsMeetFloor ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {(liveMarginSummary.minMarginBps / 100).toFixed(1)}% –{' '}
                  {(liveMarginSummary.maxMarginBps / 100).toFixed(1)}%
                </span>
              ) : (
                <span className="text-slate-500">—</span>
              )}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-slate-800 pt-3">
            <p className="text-[11px] text-slate-400">
              Colorways ({uniqueColors.length}) &bull; {offer.variants.length} SKUs
            </p>
            <div className="flex flex-wrap gap-1.5">
              {uniqueColors.slice(0, 18).map((c) => (
                <span
                  key={c.colorHex}
                  title={c.colorName}
                  className="h-4 w-4 rounded-full border border-slate-600"
                  style={{ backgroundColor: c.colorHex }}
                />
              ))}
              {uniqueColors.length > 18 ? (
                <span className="text-[10px] text-slate-400">
                  +{uniqueColors.length - 18}
                </span>
              ) : null}
            </div>
          </div>

          {!allReadinessMet && readinessBlockers.length > 0 ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-[11px] text-amber-200">
              <p className="font-semibold">Before marking Ready for Review:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-300/90">
                {readinessBlockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          ) : publishingEligibility === 'SAMPLE_ONLY' ? (
            <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-[11px] text-amber-200">
              <p>
                Readiness checks passed — marked <strong>Sample Only</strong> (Shopify{' '}
                <code>DRAFT</code> only until print spec is verified or admin-overridden).
              </p>
              <Link
                href={`/reviews/new?offerId=${encodeURIComponent(offer.id)}`}
                className="inline-flex min-h-[32px] items-center justify-center rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                Prepare Shopify Listing
              </Link>
            </div>
          ) : (
            <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3 text-[11px] text-emerald-200">
              <p>All readiness checks passed. Ready for HITL review &amp; Shopify draft publish.</p>
              <Link
                href={`/reviews/new?offerId=${encodeURIComponent(offer.id)}`}
                className="inline-flex min-h-[32px] items-center justify-center rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                Prepare Shopify Listing
              </Link>
            </div>
          )}
        </aside>
      </div>

      {/* Full-Size Mockup Lightbox */}
      <MockupLightbox
        items={activeLightboxItems}
        activeIndex={lightboxState?.index ?? null}
        canOperate={canOperate}
        deletingId={deletingMockupId}
        savingPrimary={savingPrimary}
        onClose={() => setLightboxState(null)}
        onNavigate={(nextIdx) =>
          setLightboxState((prev) => (prev ? { ...prev, index: nextIdx } : null))
        }
        onSetPrimary={(id) => void handleSetPrimaryMockup(id)}
        onDelete={handleDeleteMockup}
      />

      {/* Delete Offer Confirmation Modal */}
      {deleteOfferModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete offer"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">Delete Single Product Offer?</h3>
            <p className="text-xs text-slate-300">
              This will permanently remove <strong>{offer.title}</strong> ({offer.variants.length}{' '}
              variants) and its merchandising configuration. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingOffer}
                onClick={() => setDeleteOfferModalOpen(false)}
                className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingOffer}
                onClick={() => void handleDelete()}
                className="rounded-md bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deletingOffer ? 'Deleting...' : 'Confirm Delete Offer'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Floating Bottom-Right Toast Notification (only when distinct from inline banner) */}
      {toast && toast.message !== feedback && toast.message !== error ? (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-40 flex max-w-sm items-center gap-3 rounded-lg border px-4 py-3 text-xs shadow-2xl backdrop-blur ${
            toast.kind === 'success'
              ? 'border-emerald-600 bg-emerald-950/90 text-emerald-100'
              : toast.kind === 'warning'
                ? 'border-amber-600 bg-amber-950/90 text-amber-100'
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

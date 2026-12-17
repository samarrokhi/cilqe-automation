'use client';

import type {
  ArtworkPackageDto,
  BlankCategory,
  CalibrationGridResponseDto,
  CatalogFamilyPrintZonesResponseDto,
  CilqeProductTemplateDto,
  GenerateGuidedMockupPreviewResponseDto,
  GuidedOutputQuality,
  MockupScenePreset,
  PatternSubtype,
  PrintPlacement,
  PrintProfileDto,
  PrintSpecDocumentDto,
  PrintSpecSuggestionDto,
  PrintSpecSuggestionsResponseDto,
  ProductReferencePhotoDto,
  ProductTemplatePrintZoneDto,
  ProviderId,
  ReferencePhotoRole,
  SupplierPrintZoneDto,
  SynthesizePatternedBlankResponseDto,
  TemplateVariantSnapshotDto,
  VerifyPrintZoneSampleResponseDto,
} from '@cilqe/generated-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MockupLightbox, type LightboxMockupItem } from '@/components/MockupLightbox';
import { slugifyFilename } from '@/lib/merchandising-ui-helpers';
import {
  classifyPrintSpecRiskTierClient,
  derivePrintSpecProvenanceClient,
  evaluateUnverifiedSafeMarginPxClient,
  getAnatomicalPlacementGuidanceClient,
  isVerifiedPrintSpecProvenanceClient,
} from '@/lib/print-spec-policy-client';
import { SampleVerificationModal } from './SampleVerificationModal';
import {
  VisualPrintZoneCalibrator,
  buildDefaultVisualCalibration,
} from './VisualPrintZoneCalibrator';
import {
  buildSupplierSpecInquiryText,
  extractDistinctColors,
  extractManufacturerMeta,
  formatMatchConfidenceBadge,
  formatPrintSpecProvenanceBadge,
  formatPrintSpecRiskTierBadge,
  placementLabel,
  placementToView,
} from './wizard-helpers';

export interface Step4PrintZonesStudioProps {
  readonly templateId?: string | null;
  readonly provider: ProviderId;
  readonly catalogUid: string;
  readonly externalFamilyKey: string;
  readonly familyName: string;
  readonly brand?: string | null;
  readonly category: BlankCategory;
  readonly fabricSummary: string | null;
  readonly printPlacementLabel: string | null;
  readonly familyAttributes: Record<string, string>;
  readonly variants: readonly TemplateVariantSnapshotDto[];
  readonly printZones: readonly ProductTemplatePrintZoneDto[];
  readonly referencePhotos: readonly ProductReferencePhotoDto[];
  readonly printSpecs: readonly PrintSpecDocumentDto[];
  readonly artworks: readonly ArtworkPackageDto[];
  readonly onChangePrintZones: (zones: ProductTemplatePrintZoneDto[]) => void;
  readonly onReferencePhotoUploaded: (photo: ProductReferencePhotoDto) => void;
  readonly onReferencePhotoDeleted: (photoId: string) => void;
  readonly onPrintSpecParsed: (spec: PrintSpecDocumentDto) => void;
  readonly onArtworkUploaded: (artwork: ArtworkPackageDto) => void;
  readonly onEnsureTemplateSaved?: () => Promise<string | null>;
  readonly onTemplateUpdatedFromServer?: (template: CilqeProductTemplateDto) => void;
}

const SCENE_OPTIONS: ReadonlyArray<{ value: '' | MockupScenePreset; label: string }> = [
  { value: '', label: 'Match Reference Photo (exact setting & angle)' },
  { value: 'minimal-studio-model', label: 'Minimal Studio Model' },
  { value: 'cafe-tabletop', label: 'Cafe Tabletop' },
  { value: 'gallery-wall-frame', label: 'Gallery Wall Frame' },
  { value: 'urban-streetwear', label: 'Urban Streetwear' },
];

interface GeneratedMockupResult {
  readonly id: string;
  readonly placement: PrintPlacement;
  readonly colorLabel: string;
  readonly colorHex: string | null;
  readonly createdAt: string;
  readonly response: GenerateGuidedMockupPreviewResponseDto;
}

function toBffCreativeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('/api/creative/')) return url;
  if (url.startsWith('/v1/')) return `/api/creative/${url.slice(4)}`;
  return url;
}

function getZonePhotoIds(
  zone: Pick<ProductTemplatePrintZoneDto, 'view' | 'referencePhotoIds'>,
  referencePhotos: readonly ProductReferencePhotoDto[],
  externalFamilyKey: string,
): string[] {
  const explicit = zone.referencePhotoIds ?? [];
  const viewLower = zone.view.toLowerCase();
  const familyMatches = referencePhotos
    .filter(
      (p) =>
        p.blankFamilyKey === externalFamilyKey &&
        p.photoRole !== 'PATTERN_SWATCH' &&
        p.view.toLowerCase() === viewLower,
    )
    .map((p) => p.id);
  return [...new Set([...explicit, ...familyMatches])];
}

function getZoneSpecIds(zone: ProductTemplatePrintZoneDto): string[] {
  return [
    ...new Set([
      ...(zone.printSpecIds ?? []),
      ...(zone.printSpecId ? [zone.printSpecId] : []),
    ]),
  ];
}

export function Step4PrintZonesStudio({
  templateId = null,
  provider,
  catalogUid,
  externalFamilyKey,
  familyName,
  brand = null,
  category,
  fabricSummary,
  printPlacementLabel,
  familyAttributes,
  variants,
  printZones,
  referencePhotos,
  printSpecs,
  artworks,
  onChangePrintZones,
  onReferencePhotoUploaded,
  onReferencePhotoDeleted,
  onPrintSpecParsed,
  onArtworkUploaded,
  onEnsureTemplateSaved,
  onTemplateUpdatedFromServer,
}: Step4PrintZonesStudioProps) {
  const safeZones: ProductTemplatePrintZoneDto[] = useMemo(
    () =>
      printZones.length > 0
        ? [...printZones]
        : [
            {
              placement: 'default',
              view: 'front',
              widthInches: 12,
              heightInches: 16,
              minDpi: 300,
              printSpecId: null,
              printSpecPreviewUrl: null,
              printSpecIds: [],
              referencePhotoIds: [],
              placementNotes: null,
              studioBlankBaseIds: [],
            },
          ],
    [printZones],
  );

  const [activePlacement, setActivePlacement] = useState<PrintPlacement>(
    safeZones[0]?.placement ?? 'default',
  );
  const [supplierZones, setSupplierZones] = useState<SupplierPrintZoneDto[]>([]);
  const [resolvedProfiles, setResolvedProfiles] = useState<PrintProfileDto[]>([]);
  const [loadingSupplierZones, setLoadingSupplierZones] = useState(false);

  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [synthesizingColorSlug, setSynthesizingColorSlug] = useState<string | null>(null);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);
  const [parsingSpecs, setParsingSpecs] = useState(false);
  const [uploadingArtwork, setUploadingArtwork] = useState(false);

  const distinctColors = useMemo(
    () =>
      extractDistinctColors(variants, category, fabricSummary, {
        familyName,
        familyAttributes,
      }),
    [variants, category, fabricSummary, familyName, familyAttributes],
  );
  const patternedColors = useMemo(
    () => distinctColors.filter((c) => c.textilePattern === 'PATTERNED'),
    [distinctColors],
  );

  const [selectedArtworkId, setSelectedArtworkId] = useState<string>(artworks[0]?.id ?? '');
  const [selectedMockupPlacements, setSelectedMockupPlacements] = useState<PrintPlacement[]>(() => [
    safeZones[0]?.placement ?? 'default',
  ]);
  const [selectedColorSlugs, setSelectedColorSlugs] = useState<string[]>(() =>
    distinctColors[0] ? [distinctColors[0].slug] : ['original'],
  );
  const [scenePreset, setScenePreset] = useState<'' | MockupScenePreset>('');
  const [outputQuality, setOutputQuality] = useState<GuidedOutputQuality>('STANDARD_2K');
  const [customPrompt, setCustomPrompt] = useState<string>('');
  const [generatingMockups, setGeneratingMockups] = useState(false);
  const [generatedMockups, setGeneratedMockups] = useState<GeneratedMockupResult[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [showAdvancedSpecs, setShowAdvancedSpecs] = useState(false);
  const [showSceneOptions, setShowSceneOptions] = useState(false);
  const [showVisualCalibrator, setShowVisualCalibrator] = useState(false);
  const [suggestions, setSuggestions] = useState<PrintSpecSuggestionDto[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [downloadingGrid, setDownloadingGrid] = useState(false);
  const [showSampleModal, setShowSampleModal] = useState(false);
  const [copiedInquiryText, setCopiedInquiryText] = useState<string | null>(null);

  const { manufacturer, manufacturerSku } = useMemo(
    () => extractManufacturerMeta(familyAttributes, brand),
    [familyAttributes, brand],
  );

  const guidedLightboxItems: LightboxMockupItem[] = useMemo(
    () =>
      generatedMockups.map((item) => {
        const ext = item.response.mimeType.replace('image/', '') || 'webp';
        return {
          id: item.id,
          imageUrl: `data:${item.response.mimeType};base64,${item.response.previewBase64}`,
          title: `${placementLabel(item.placement)} · ${item.colorLabel}`,
          subtitle: `${familyName} (${item.response.engine})`,
          kind: scenePreset ? 'AI_LIFESTYLE' : 'STUDIO_2D',
          scenePreset: scenePreset || null,
          colorHex: item.colorHex ?? '#ffffff',
          colorName: item.colorLabel,
          view: placementLabel(item.placement),
          widthPx: item.response.widthPx,
          heightPx: item.response.heightPx,
          mimeType: item.response.mimeType,
          createdAt: item.createdAt,
          isPrimary: false,
          downloadFilename: `${slugifyFilename(familyName)}-${slugifyFilename(item.placement)}-${slugifyFilename(item.colorLabel)}.${ext}`,
        };
      }),
    [generatedMockups, familyName, scenePreset],
  );

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Keep selected color slugs aligned when Step 1 colors load
  useEffect(() => {
    setSelectedColorSlugs((prev) => {
      const valid = prev.filter(
        (slug) => slug === 'original' || distinctColors.some((c) => c.slug === slug),
      );
      if (valid.length > 0) return valid;
      return distinctColors[0] ? [distinctColors[0].slug] : ['original'];
    });
  }, [distinctColors]);

  const loadSupplierPrintZones = useCallback(async () => {
    if (!externalFamilyKey || !catalogUid) return;
    setLoadingSupplierZones(true);
    try {
      const [zonesRes, profilesRes] = await Promise.all([
        fetch(
          `/api/catalog/providers/${encodeURIComponent(provider)}/catalogs/${encodeURIComponent(catalogUid)}/print-zones`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              familyKey: externalFamilyKey,
              familyAttributes,
              ...(variants[0]?.externalProductUid
                ? { sampleProductUid: variants[0].externalProductUid }
                : {}),
            }),
          },
        ).catch(() => null),
        variants.length > 0
          ? fetch('/api/creative/print-profiles/resolve', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                targetId: externalFamilyKey,
                category,
                catalogUid,
                familyName,
                printPlacementLabel,
                familyAttributes,
                variants: variants.slice(0, 12).map((v) => ({
                  externalProductUid: v.externalProductUid,
                  title: v.title,
                  options: v.options,
                  dimensions: v.dimensions,
                })),
              }),
            }).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (zonesRes?.ok) {
        const data = (await zonesRes.json()) as CatalogFamilyPrintZonesResponseDto;
        setSupplierZones(data.zones ?? []);
      }
      if (profilesRes?.ok) {
        const pData = (await profilesRes.json()) as { items?: PrintProfileDto[] };
        setResolvedProfiles(pData.items ?? []);
      }
    } finally {
      setLoadingSupplierZones(false);
    }
  }, [
    provider,
    catalogUid,
    externalFamilyKey,
    familyAttributes,
    variants,
    category,
    familyName,
    printPlacementLabel,
  ]);

  useEffect(() => {
    void loadSupplierPrintZones();
  }, [loadSupplierPrintZones]);

  // Unified list of all print zones (enabled template zones + discovered supplier zones)
  const allDisplayZones = useMemo(() => {
    const byPlacement = new Map<
      PrintPlacement,
      {
        placement: PrintPlacement;
        view: string;
        label: string;
        isActiveInTemplate: boolean;
        includedInSelectedFamily: boolean;
        sourceCodes: readonly string[];
        zone: ProductTemplatePrintZoneDto;
      }
    >();

    for (const z of safeZones) {
      byPlacement.set(z.placement, {
        placement: z.placement,
        view: z.view,
        label: placementLabel(z.placement),
        isActiveInTemplate: true,
        includedInSelectedFamily: true,
        sourceCodes: [],
        zone: z,
      });
    }

    for (const sz of supplierZones) {
      const existing = byPlacement.get(sz.placement);
      const profile = resolvedProfiles.find((p) => p.placement === sz.placement);
      if (existing) {
        byPlacement.set(sz.placement, {
          ...existing,
          label: sz.label || existing.label,
          includedInSelectedFamily: sz.includedInSelectedFamily,
          sourceCodes: sz.sourceCodes,
        });
      } else {
        const matchingPhotoIds = referencePhotos
          .filter(
            (p) =>
              p.blankFamilyKey === externalFamilyKey &&
              p.view.toLowerCase() === sz.view.toLowerCase(),
          )
          .map((p) => p.id);
        byPlacement.set(sz.placement, {
          placement: sz.placement,
          view: sz.view,
          label: sz.label || placementLabel(sz.placement),
          isActiveInTemplate: false,
          includedInSelectedFamily: sz.includedInSelectedFamily,
          sourceCodes: sz.sourceCodes,
          zone: {
            placement: sz.placement,
            view: sz.view,
            widthInches: profile?.widthInches ?? sz.widthInches ?? 12,
            heightInches: profile?.heightInches ?? sz.heightInches ?? 16,
            minDpi: profile?.minDpi ?? sz.minDpi ?? 300,
            printSpecId: null,
            printSpecPreviewUrl: null,
            printSpecIds: [],
            referencePhotoIds: matchingPhotoIds,
            placementNotes: null,
            studioBlankBaseIds: [],
          },
        });
      }
    }

    return [...byPlacement.values()];
  }, [safeZones, supplierZones, resolvedProfiles, referencePhotos, externalFamilyKey]);

  const activeEntry =
    allDisplayZones.find((z) => z.placement === activePlacement) ?? allDisplayZones[0]!;
  const activeZone = activeEntry.zone;
  const activeView = placementToView(activeZone.placement);

  const activeSpecIds = useMemo(() => getZoneSpecIds(activeZone), [activeZone]);
  const activeGuides = useMemo(() => {
    const map = new Map(printSpecs.map((s) => [s.id, s]));
    return activeSpecIds
      .map((id) => map.get(id))
      .filter((s): s is PrintSpecDocumentDto => s !== undefined);
  }, [activeSpecIds, printSpecs]);

  useEffect(() => {
    if (activeGuides.length > 0) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    setLoadingSuggestions(true);
    const params = new URLSearchParams();
    params.set('category', category);
    params.set('placement', activeZone.placement);
    params.set('widthInches', String(activeZone.widthInches));
    params.set('heightInches', String(activeZone.heightInches));
    if (catalogUid) params.set('catalogUid', catalogUid);
    if (externalFamilyKey) params.set('blankFamilyKey', externalFamilyKey);
    if (manufacturer) params.set('manufacturer', manufacturer);
    if (manufacturerSku) params.set('manufacturerSku', manufacturerSku);
    params.set('limit', '5');

    fetch(`/api/creative/print-specs/suggestions?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as PrintSpecSuggestionsResponseDto;
        if (!controller.signal.aborted) {
          setSuggestions(data.items ?? []);
        }
      })
      .catch(() => {
        // Non-blocking advisory fetch
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingSuggestions(false);
        }
      });

    return () => controller.abort();
  }, [
    activeGuides.length,
    category,
    activeZone.placement,
    activeZone.widthInches,
    activeZone.heightInches,
    catalogUid,
    externalFamilyKey,
    manufacturer,
    manufacturerSku,
  ]);

  const activePhotoIds = useMemo(
    () => getZonePhotoIds(activeZone, referencePhotos, externalFamilyKey),
    [activeZone, referencePhotos, externalFamilyKey],
  );

  const activePhotos = useMemo(() => {
    const idSet = new Set(activePhotoIds);
    return referencePhotos.filter((p) => idSet.has(p.id) && p.photoRole !== 'PATTERN_SWATCH');
  }, [activePhotoIds, referencePhotos]);

  const familySwatchesBySlug = useMemo(() => {
    const map = new Map<string, ProductReferencePhotoDto>();
    for (const p of referencePhotos) {
      if (p.blankFamilyKey !== externalFamilyKey || p.photoRole !== 'PATTERN_SWATCH') continue;
      if (p.colorSlug && !map.has(p.colorSlug)) {
        map.set(p.colorSlug, p);
      }
    }
    return map;
  }, [referencePhotos, externalFamilyKey]);

  const activeExactBySlug = useMemo(() => {
    const map = new Map<string, ProductReferencePhotoDto>();
    const viewLower = activeView.toLowerCase();
    for (const p of referencePhotos) {
      if (
        p.blankFamilyKey !== externalFamilyKey ||
        p.photoRole !== 'COLORWAY_EXACT' ||
        p.view.toLowerCase() !== viewLower
      ) {
        continue;
      }
      if (p.colorSlug && !map.has(p.colorSlug)) {
        map.set(p.colorSlug, p);
      }
    }
    return map;
  }, [referencePhotos, externalFamilyKey, activeView]);

  const activeBasePhoto = useMemo(
    () => activePhotos.find((p) => (p.photoRole ?? 'PRODUCT_BASE') === 'PRODUCT_BASE') ?? activePhotos[0] ?? null,
    [activePhotos],
  );

  const resolveZonePolicy = useCallback(
    (zone: ProductTemplatePrintZoneDto) => {
      const specIds = getZoneSpecIds(zone);
      const riskTier = classifyPrintSpecRiskTierClient({
        category,
        familyName,
        catalogUid,
        printPlacementLabel,
        familyAttributes,
        placement: zone.placement,
      });
      const matchesDynamic = resolvedProfiles.some(
        (p) =>
          p.placement === zone.placement &&
          p.source === 'DYNAMIC_VARIANT' &&
          Math.abs(p.widthInches - zone.widthInches) < 0.05 &&
          Math.abs(p.heightInches - zone.heightInches) < 0.05,
      );
      const provenance = derivePrintSpecProvenanceClient({
        explicitProvenance: zone.specProvenance,
        printSpecIds: specIds,
        legacyPrintSpecId: zone.printSpecId ?? null,
        hasVisualCalibration: Boolean(zone.visualCalibration),
        matchesDynamicProfile: matchesDynamic,
        matchesCategoryFallback: zone.specProvenance === 'CATEGORY_FALLBACK',
      });
      return {
        riskTier,
        provenance,
        isVerified: isVerifiedPrintSpecProvenanceClient(provenance),
        safeMarginEval: evaluateUnverifiedSafeMarginPxClient({
          baseSafeMarginPx: 150,
          widthInches: zone.widthInches,
          heightInches: zone.heightInches,
          minDpi: zone.minDpi,
          provenance,
        }),
      };
    },
    [category, familyName, catalogUid, printPlacementLabel, familyAttributes, resolvedProfiles],
  );

  const activePolicy = useMemo(() => resolveZonePolicy(activeZone), [resolveZonePolicy, activeZone]);
  const activeRiskTier = activePolicy.riskTier;
  const activeProvenance = activePolicy.provenance;
  const activeIsVerified = activePolicy.isVerified;
  const activeSafeMarginEval = activePolicy.safeMarginEval;
  const activeRiskBadge = formatPrintSpecRiskTierBadge(activeRiskTier);
  const activeProvenanceBadge = formatPrintSpecProvenanceBadge(activeProvenance);
  const selectedArtwork = useMemo(
    () => artworks.find((a) => a.id === selectedArtworkId) ?? artworks[0] ?? null,
    [artworks, selectedArtworkId],
  );

  function ensureZoneInTemplate(
    placement: PrintPlacement,
    patch?: Partial<ProductTemplatePrintZoneDto>,
  ) {
    const exists = safeZones.some((z) => z.placement === placement);
    if (exists) {
      if (!patch) return;
      onChangePrintZones(
        safeZones.map((z) => (z.placement === placement ? { ...z, ...patch } : z)),
      );
      return;
    }
    const entry = allDisplayZones.find((e) => e.placement === placement);
    const seedZone: ProductTemplatePrintZoneDto = entry?.zone ?? {
      placement,
      view: placementToView(placement),
      widthInches: placement.startsWith('sleeve') || placement.startsWith('neck') ? 4 : 12,
      heightInches: placement.startsWith('sleeve') || placement.startsWith('neck') ? 4 : 16,
      minDpi: 300,
      printSpecId: null,
      printSpecPreviewUrl: null,
      printSpecIds: [],
      referencePhotoIds: [],
      placementNotes: null,
      studioBlankBaseIds: [],
    };
    onChangePrintZones([...safeZones, { ...seedZone, ...patch }]);
  }

  function handleSelectSideTab(placement: PrintPlacement) {
    setActivePlacement(placement);
    setSelectedMockupPlacements((prev) =>
      prev.includes(placement) ? prev : [...prev, placement],
    );
  }

  function handleRemovePlacement(placement: PrintPlacement) {
    if (safeZones.length <= 1) return;
    const remaining = safeZones.filter((z) => z.placement !== placement);
    onChangePrintZones(remaining);
    if (activePlacement === placement && remaining[0]) {
      setActivePlacement(remaining[0].placement);
    }
  }

  async function handleReferencePhotosUpload(
    files: FileList | null,
    roleMeta?: {
      readonly photoRole: ReferencePhotoRole;
      readonly colorSlug: string;
      readonly colorName: string;
      readonly patternSubtype: PatternSubtype | null;
    },
  ) {
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    setError(null);
    setFeedback(null);

    const addedIds: string[] = [];
    const errors: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.set('blankFamilyKey', externalFamilyKey || 'custom-product');
        form.set('category', category);
        form.set('view', activeView);
        form.set(
          'label',
          roleMeta
            ? `${familyName || 'Product'} (${roleMeta.colorName}${roleMeta.photoRole === 'PATTERN_SWATCH' ? ' Swatch' : ` · ${placementLabel(activeZone.placement)}`})`
            : `${familyName || 'Product'} (${placementLabel(activeZone.placement)}) — ${file.name.replace(/\.[^.]+$/, '')}`,
        );
        if (roleMeta) {
          form.set('photoRole', roleMeta.photoRole);
          form.set('colorSlug', roleMeta.colorSlug);
          form.set('textilePattern', 'PATTERNED');
          if (roleMeta.patternSubtype) {
            form.set('patternSubtype', roleMeta.patternSubtype);
          }
        }
        form.set('file', file);

        const res = await fetch('/api/creative/reference-photos', {
          method: 'POST',
          headers: {
            'idempotency-key': `ref-photo-${crypto.randomUUID()}`,
          },
          body: form,
        });
        const body = (await res.json().catch(() => ({}))) as ProductReferencePhotoDto & {
          message?: string;
        };
        if (!res.ok) {
          errors.push(`${file.name}: ${body.message ?? 'Upload failed'}`);
          continue;
        }
        onReferencePhotoUploaded(body);
        if (!roleMeta || roleMeta.photoRole !== 'PATTERN_SWATCH') {
          addedIds.push(body.id);
        }
      }

      if (addedIds.length > 0) {
        const mergedPhotoIds = [...new Set([...activePhotoIds, ...addedIds])];
        ensureZoneInTemplate(activeZone.placement, { referencePhotoIds: mergedPhotoIds });
        setSelectedMockupPlacements((prev) =>
          prev.includes(activeZone.placement) ? prev : [...prev, activeZone.placement],
        );
        setFeedback(
          `Uploaded ${addedIds.length} ${placementLabel(activeZone.placement)} reference photo${addedIds.length === 1 ? '' : 's'}.`,
        );
      } else if (roleMeta?.photoRole === 'PATTERN_SWATCH' && errors.length === 0) {
        setFeedback(`Uploaded fabric pattern swatch for ${roleMeta.colorName}.`);
      }
      if (errors.length > 0) {
        setError(errors.join(' · '));
      }
    } finally {
      setUploadingPhotos(false);
    }
  }

  async function handleSynthesizePatternedBlank(color: (typeof distinctColors)[number]) {
    if (!activeBasePhoto) {
      setError(`Upload at least 1 base ${activeEntry.label} product photo first.`);
      return;
    }
    const swatch = familySwatchesBySlug.get(color.slug);
    if (!swatch && !color.contrastSpec) {
      setError(`Upload a fabric swatch for ${color.name} before synthesizing a blank.`);
      return;
    }
    setSynthesizingColorSlug(color.slug);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/creative/reference-photos/synthesize', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': `synth-blank-${externalFamilyKey}-${activeView}-${color.slug}-${Date.now()}`,
        },
        body: JSON.stringify({
          blankFamilyKey: externalFamilyKey || 'custom-product',
          category,
          view: activeView,
          baseReferencePhotoId: activeBasePhoto.id,
          ...(swatch ? { swatchReferencePhotoId: swatch.id } : {}),
          colorSlug: color.slug,
          colorName: color.name,
          colorHex: color.hex,
          textilePattern: color.textilePattern,
          ...(color.patternSubtype ? { patternSubtype: color.patternSubtype } : {}),
          ...(color.contrastSpec ? { contrastSpec: color.contrastSpec } : {}),
          outputQuality,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as SynthesizePatternedBlankResponseDto & {
        message?: string;
      };
      if (!res.ok || !data.photo) {
        setError(data.message ?? `Failed to synthesize patterned blank for ${color.name}.`);
        return;
      }
      onReferencePhotoUploaded(data.photo);
      const mergedPhotoIds = [...new Set([...activePhotoIds, data.photo.id])];
      ensureZoneInTemplate(activeZone.placement, { referencePhotoIds: mergedPhotoIds });
      setFeedback(`Synthesized and cached exact blank photo for ${color.name} (${data.engine}).`);
    } finally {
      setSynthesizingColorSlug(null);
    }
  }

  async function handleRemoveReferencePhoto(photoId: string) {
    setDeletingPhotoId(photoId);
    setError(null);
    try {
      const res = await fetch(
        `/api/creative/reference-photos/${encodeURIComponent(photoId)}`,
        { method: 'DELETE' },
      );
      if (!res.ok && res.status !== 404) {
        const errBody = (await res.json().catch(() => ({}))) as { message?: string };
        setError(errBody.message ?? 'Failed to delete reference photo.');
        return;
      }
      onReferencePhotoDeleted(photoId);
      onChangePrintZones(
        safeZones.map((z) => ({
          ...z,
          referencePhotoIds: (z.referencePhotoIds ?? []).filter((id) => id !== photoId),
        })),
      );
    } finally {
      setDeletingPhotoId(null);
    }
  }

  async function handlePrintGuidesUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setParsingSpecs(true);
    setError(null);
    setFeedback(null);

    const parsedDocs: PrintSpecDocumentDto[] = [];
    const errors: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.set('category', category);
        form.set('placement', activeZone.placement);
        if (manufacturer) form.set('manufacturer', manufacturer);
        if (manufacturerSku) form.set('manufacturerSku', manufacturerSku);
        if (catalogUid) form.set('catalogUid', catalogUid);
        if (externalFamilyKey) form.set('blankFamilyKey', externalFamilyKey);
        form.set('file', file);

        const res = await fetch('/api/creative/print-specs/parse', {
          method: 'POST',
          headers: {
            'idempotency-key': `print-spec-${crypto.randomUUID()}`,
          },
          body: form,
        });
        const body = (await res.json().catch(() => ({}))) as PrintSpecDocumentDto & {
          message?: string;
        };
        if (!res.ok) {
          errors.push(`${file.name}: ${body.message ?? 'Could not parse guide'}`);
          continue;
        }
        onPrintSpecParsed(body);
        parsedDocs.push(body);
      }

      if (parsedDocs.length > 0) {
        const mergedSpecIds = [
          ...new Set([...activeSpecIds, ...parsedDocs.map((d) => d.id)]),
        ];
        const latestDoc = parsedDocs[parsedDocs.length - 1]!;
        const primaryArea =
          latestDoc.detectedAreas.find((a) => a.placement === activeZone.placement) ??
          latestDoc.detectedAreas[0];

        ensureZoneInTemplate(activeZone.placement, {
          printSpecIds: mergedSpecIds,
          printSpecId: mergedSpecIds[0] ?? null,
          printSpecPreviewUrl: toBffCreativeUrl(latestDoc.previewUrl),
          specProvenance: 'SUPPLIER_GUIDE',
          riskTier: activeRiskTier,
          ...(primaryArea
            ? {
                widthInches: primaryArea.widthInches,
                heightInches: primaryArea.heightInches,
                minDpi: Math.max(300, primaryArea.minDpi),
              }
            : {}),
        });
        if (latestDoc.detectedAreas.length > 1) {
          handleSyncDetectedAreas(latestDoc);
        } else {
          setFeedback(
            `Attached ${parsedDocs.length} print guide${parsedDocs.length === 1 ? '' : 's'} to ${placementLabel(activeZone.placement)}.`,
          );
        }
      }
      if (errors.length > 0) {
        setError(errors.join(' · '));
      }
    } finally {
      setParsingSpecs(false);
    }
  }

  function handleReuseSuggestedSpec(suggestion: PrintSpecSuggestionDto) {
    onPrintSpecParsed(suggestion.spec);
    const mergedSpecIds = [...new Set([...activeSpecIds, suggestion.spec.id])];
    const primaryArea =
      suggestion.spec.detectedAreas.find((a) => a.placement === activeZone.placement) ??
      suggestion.spec.detectedAreas[0];

    ensureZoneInTemplate(activeZone.placement, {
      printSpecIds: mergedSpecIds,
      printSpecId: mergedSpecIds[0] ?? suggestion.spec.id,
      printSpecPreviewUrl: toBffCreativeUrl(suggestion.spec.previewUrl),
      inheritedFromSpecId: suggestion.spec.id,
      specProvenance: 'MANUFACTURER_SKU_INHERITED',
      riskTier: activeRiskTier,
      ...(primaryArea
        ? {
            widthInches: primaryArea.widthInches,
            heightInches: primaryArea.heightInches,
            minDpi: Math.max(300, primaryArea.minDpi),
          }
        : {}),
    });
    setFeedback(
      `Reused print guide "${suggestion.spec.sourceFilename}" (${suggestion.matchReason}).`,
    );
  }

  async function handleDownloadCalibrationGrid() {
    setDownloadingGrid(true);
    setError(null);
    setFeedback(null);
    try {
      const requireAlpha = category !== 'mug' && category !== 'poster' && category !== 'phone-case';
      const label = `${familyName || 'Blank'} · ${activeEntry.label}`.slice(0, 120);
      const res = await fetch('/api/creative/print-specs/calibration-grid', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          widthInches: activeZone.widthInches,
          heightInches: activeZone.heightInches,
          minDpi: Math.max(300, activeZone.minDpi),
          requireAlpha,
          label,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as CalibrationGridResponseDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(data.message ?? 'Failed to generate 300 DPI calibration grid.');
        return;
      }

      const bffImageUrl = toBffCreativeUrl(data.imageUrl);
      if (bffImageUrl) {
        const imgRes = await fetch(bffImageUrl);
        if (imgRes.ok) {
          const blob = await imgRes.blob();
          const objectUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = objectUrl;
          link.download = `calibration-grid-${slugifyFilename(familyName || 'blank')}-${activeZone.placement}-${data.widthPx}x${data.heightPx}.png`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(objectUrl);
        }
      }
      setFeedback(
        `Generated ${data.widthPx}×${data.heightPx} px (${data.dpi} DPI) calibration grid PNG.`,
      );
    } finally {
      setDownloadingGrid(false);
    }
  }

  async function handleCopySupplierInquiry() {
    const missing = safeZones
      .filter((z) => getZoneSpecIds(z).length === 0 && z.specProvenance !== 'SAMPLE_VERIFIED')
      .map((z) => z.placement);
    const missingPlacements = missing.includes(activeZone.placement)
      ? missing
      : [activeZone.placement, ...missing];

    const text = buildSupplierSpecInquiryText({
      provider,
      familyName: familyName || 'Unnamed Blank',
      catalogUid,
      productUid: variants[0]?.externalProductUid ?? null,
      manufacturer,
      manufacturerSku,
      missingPlacements,
    });

    setCopiedInquiryText(text);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text).catch(() => undefined);
    }
    setFeedback('Copied pre-filled supplier print specification inquiry.');
  }

  function handleSampleVerified(res: VerifyPrintZoneSampleResponseDto) {
    if (onTemplateUpdatedFromServer) {
      onTemplateUpdatedFromServer(res.template);
    } else {
      onChangePrintZones(res.template.printZones);
    }
    setFeedback(
      `Sample verified for ${placementLabel(res.verification.placement)}: ${res.verification.measuredWidthInches}×${res.verification.measuredHeightInches}" (SAMPLE_VERIFIED).`,
    );
  }

  function handleRemoveGuide(specId: string) {
    const nextIds = activeSpecIds.filter((id) => id !== specId);
    const nextPrimaryId = nextIds[0] ?? null;
    const nextPrimarySpec = nextPrimaryId
      ? printSpecs.find((s) => s.id === nextPrimaryId)
      : undefined;
    const nextProvenance = derivePrintSpecProvenanceClient({
      printSpecIds: nextIds,
      legacyPrintSpecId: nextPrimaryId,
      hasVisualCalibration: Boolean(activeZone.visualCalibration),
    });
    ensureZoneInTemplate(activeZone.placement, {
      printSpecIds: nextIds,
      printSpecId: nextPrimaryId,
      printSpecPreviewUrl: nextPrimarySpec ? toBffCreativeUrl(nextPrimarySpec.previewUrl) : null,
      specProvenance: nextProvenance,
      riskTier: activeRiskTier,
    });
  }

  function handleSyncDetectedAreas(spec: PrintSpecDocumentDto) {
    const nextMap = new Map<PrintPlacement, ProductTemplatePrintZoneDto>();
    for (const z of safeZones) nextMap.set(z.placement, z);
    for (const area of spec.detectedAreas) {
      const existing = nextMap.get(area.placement);
      const existingSpecs = existing ? getZoneSpecIds(existing) : [];
      const mergedSpecIds = [...new Set([...existingSpecs, spec.id])];
      const view = placementToView(area.placement);
      const existingPhotos = existing
        ? getZonePhotoIds(existing, referencePhotos, externalFamilyKey)
        : referencePhotos
            .filter(
              (p) =>
                p.blankFamilyKey === externalFamilyKey && p.view.toLowerCase() === view,
            )
            .map((p) => p.id);

      nextMap.set(area.placement, {
        placement: area.placement,
        view,
        widthInches: area.widthInches,
        heightInches: area.heightInches,
        minDpi: Math.max(300, area.minDpi),
        printSpecId: mergedSpecIds[0] ?? spec.id,
        printSpecPreviewUrl: toBffCreativeUrl(spec.previewUrl),
        printSpecIds: mergedSpecIds,
        referencePhotoIds: existingPhotos,
        placementNotes: existing?.placementNotes ?? null,
        studioBlankBaseIds: existing?.studioBlankBaseIds ?? [],
        specProvenance: 'SUPPLIER_GUIDE',
        riskTier: classifyPrintSpecRiskTierClient({
          category,
          familyName,
          catalogUid,
          printPlacementLabel,
          familyAttributes,
          placement: area.placement,
        }),
        ...(existing?.visualCalibration !== undefined
          ? { visualCalibration: existing.visualCalibration }
          : {}),
      });
    }
    onChangePrintZones([...nextMap.values()]);
    setFeedback(
      `Synced ${spec.detectedAreas.length} detected side(s) from ${spec.sourceFilename}.`,
    );
  }

  async function handleInlineArtworkUpload(file: File | null) {
    if (!file) return;
    setUploadingArtwork(true);
    setError(null);
    setFeedback(null);
    try {
      const form = new FormData();
      form.set('title', file.name.replace(/\.[^.]+$/, '') || 'Wizard Artwork');
      form.set('file', file);

      const res = await fetch('/api/creative/artwork-packages', {
        method: 'POST',
        headers: {
          'idempotency-key': `wizard-art-${crypto.randomUUID()}`,
        },
        body: form,
      });
      const body = (await res.json().catch(() => ({}))) as ArtworkPackageDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Artwork upload failed pre-flight validation.');
        return;
      }
      onArtworkUploaded(body);
      setSelectedArtworkId(body.id);
      setFeedback(
        `Uploaded artwork "${body.title}" (${body.widthPx}×${body.heightPx} px).`,
      );
    } finally {
      setUploadingArtwork(false);
    }
  }

  function toggleMockupPlacement(placement: PrintPlacement) {
    setSelectedMockupPlacements((prev) =>
      prev.includes(placement)
        ? prev.length > 1
          ? prev.filter((p) => p !== placement)
          : prev
        : [...prev, placement],
    );
  }

  function toggleColorSlug(slug: string) {
    if (slug === 'original') {
      setSelectedColorSlugs(['original']);
      return;
    }
    setSelectedColorSlugs((prev) => {
      const withoutOrig = prev.filter((s) => s !== 'original');
      if (withoutOrig.includes(slug)) {
        const next = withoutOrig.filter((s) => s !== slug);
        return next.length > 0 ? next : ['original'];
      }
      return [...withoutOrig, slug];
    });
  }

  async function handleGenerateMockups() {
    const artworkId = selectedArtworkId || artworks[0]?.id;
    if (!artworkId) {
      setError('Select or upload an artwork first.');
      return;
    }

    const targetEntries = allDisplayZones.filter((entry) =>
      selectedMockupPlacements.includes(entry.placement),
    );
    const renderableEntries = targetEntries.filter(
      (e) => getZonePhotoIds(e.zone, referencePhotos, externalFamilyKey).length > 0,
    );

    if (renderableEntries.length === 0) {
      setError('Upload at least 1 product reference photo for the selected side(s) first.');
      return;
    }

    const colorTargets =
      selectedColorSlugs.includes('original') || distinctColors.length === 0
        ? [null]
        : selectedColorSlugs
            .map((slug) => distinctColors.find((c) => c.slug === slug) ?? null)
            .filter((c): c is NonNullable<typeof c> => c !== null);

    const effectiveColors = colorTargets.length > 0 ? colorTargets : [null];

    setGeneratingMockups(true);
    setError(null);
    setFeedback(null);

    try {
      const nextResults: GeneratedMockupResult[] = [];
      for (const entry of renderableEntries) {
        const zone = entry.zone;
        const zonePhotoIds = getZonePhotoIds(zone, referencePhotos, externalFamilyKey);
        const zoneSpecIds = getZoneSpecIds(zone);
        const zonePolicy = resolveZonePolicy(zone);

        for (const selectedColor of effectiveColors) {
          const swatchForColor = selectedColor ? familySwatchesBySlug.get(selectedColor.slug) : undefined;
          const exactForColor = selectedColor
            ? referencePhotos.find(
                (p) =>
                  p.blankFamilyKey === externalFamilyKey &&
                  p.photoRole === 'COLORWAY_EXACT' &&
                  p.colorSlug === selectedColor.slug &&
                  p.view.toLowerCase() === zone.view.toLowerCase(),
              )
            : undefined;
          const effectivePhotoIds = [
            ...new Set([
              ...(exactForColor ? [exactForColor.id] : []),
              ...(swatchForColor ? [swatchForColor.id] : []),
              ...zonePhotoIds,
            ]),
          ];
          const res = await fetch('/api/creative/mockups/guided-preview', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              category,
              view: zone.view,
              placement: zone.placement,
              artworkPackageId: artworkId,
              referencePhotoIds: effectivePhotoIds.slice(0, 8),
              printSpecIds: zoneSpecIds.slice(0, 6),
              widthInches: zone.widthInches,
              heightInches: zone.heightInches,
              placementNotes: zone.placementNotes ?? null,
              specProvenance: zonePolicy.provenance,
              visualCalibration: zone.visualCalibration ?? null,
              outputQuality,
              ...(selectedColor
                ? {
                    colorHex: selectedColor.hex,
                    colorName: selectedColor.name,
                    colorSlug: selectedColor.slug,
                    textilePattern: selectedColor.textilePattern,
                    ...(selectedColor.patternSubtype
                      ? { patternSubtype: selectedColor.patternSubtype }
                      : {}),
                    ...(selectedColor.contrastSpec
                      ? { contrastSpec: selectedColor.contrastSpec }
                      : {}),
                  }
                : {}),
              scenePreset: scenePreset || null,
              ...(customPrompt.trim() ? { customPrompt: customPrompt.trim() } : {}),
            }),
          });

          const data = (await res.json().catch(() => ({}))) as GenerateGuidedMockupPreviewResponseDto & {
            message?: string;
          };
          if (!res.ok) {
            setError(
              data.message ??
                `Mockup generation failed for ${placementLabel(zone.placement)}.`,
            );
            continue;
          }

          nextResults.push({
            id: `${zone.placement}-${selectedColor?.slug ?? 'orig'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            placement: zone.placement,
            colorLabel: selectedColor?.name ?? 'Original photo color',
            colorHex: selectedColor?.hex ?? null,
            createdAt: new Date().toISOString(),
            response: data,
          });
        }
      }

      if (nextResults.length > 0) {
        setGeneratedMockups((prev) => [...nextResults, ...prev]);
        setFeedback(
          `Generated ${nextResults.length} guided mockup${nextResults.length === 1 ? '' : 's'} across ${renderableEntries.length} side(s) and ${effectiveColors.length} colorway(s).`,
        );
      }
    } finally {
      setGeneratingMockups(false);
    }
  }

  const readySideLabels = allDisplayZones
    .filter((e) => getZonePhotoIds(e.zone, referencePhotos, externalFamilyKey).length > 0)
    .map((e) => e.label);

  return (
    <div className="space-y-5">
      {/* Sticky Side / Print-Zone Switcher */}
      <div className="sticky top-2 z-20 space-y-2.5 rounded-xl border border-slate-700/80 bg-slate-900/95 p-4 shadow-lg backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-white">
              Print Sides ({allDisplayZones.length})
            </span>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
              {readySideLabels.length > 0
                ? `Photos ready: ${readySideLabels.join(', ')}`
                : 'Upload photos for Front or Back below'}
            </span>
          </div>
          <button
            type="button"
            disabled={loadingSupplierZones}
            onClick={() => void loadSupplierPrintZones()}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-emerald-500 disabled:opacity-50"
          >
            {loadingSupplierZones ? 'Refreshing...' : 'Refresh Sides'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2" data-testid="supplier-print-zone-tabs">
          {allDisplayZones.map((entry) => {
            const photoCount = getZonePhotoIds(
              entry.zone,
              referencePhotos,
              externalFamilyKey,
            ).length;
            const guideCount = getZoneSpecIds(entry.zone).length;
            const isTabActive = entry.placement === activeZone.placement;
            return (
              <div key={entry.placement} className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-testid={`placement-tab-${entry.placement}`}
                  onClick={() => handleSelectSideTab(entry.placement)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    isTabActive
                      ? 'border-emerald-500 bg-emerald-950/60 text-white shadow-sm'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      photoCount > 0
                        ? 'bg-emerald-400'
                        : entry.isActiveInTemplate
                          ? 'bg-amber-400'
                          : 'bg-slate-600'
                    }`}
                  />
                  <span>{entry.label}</span>
                  <span className="text-[10px] font-normal text-slate-400">
                    {photoCount} photo{photoCount === 1 ? '' : 's'}
                    {guideCount > 0
                      ? ` · ${guideCount} guide${guideCount === 1 ? '' : 's'}`
                      : entry.zone.visualCalibration
                        ? ' · visual'
                        : ''}
                  </span>
                  {!entry.isActiveInTemplate ? (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-medium text-slate-400">
                      Optional
                    </span>
                  ) : null}
                </button>
                {entry.isActiveInTemplate && safeZones.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Remove ${entry.label}`}
                    onClick={() => handleRemovePlacement(entry.placement)}
                    className="rounded px-1.5 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                  >
                    &times;
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200"
        >
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div className="rounded-lg border border-emerald-700 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200">
          {feedback}
        </div>
      ) : null}

      {/* Part 1: Multi-Photo Product Reference Gallery */}
      <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-white">
                1. Product Photos — {activeEntry.label} ({activePhotos.length})
              </h3>
              {activeEntry.sourceCodes.length > 0 ? (
                <span
                  title={activeEntry.sourceCodes.join(', ')}
                  className="cursor-help rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400"
                >
                  {activeEntry.sourceCodes.length} supplier code
                  {activeEntry.sourceCodes.length === 1 ? '' : 's'}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Upload one or more photos showing the {activeEntry.label.toLowerCase()} side where
              prints will appear. Switch sides anytime using the bar above.
            </p>
          </div>
          <label className="cursor-pointer rounded-lg border border-emerald-700/70 bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-500">
            <span>
              {uploadingPhotos
                ? 'Uploading Photos...'
                : `+ Upload ${activeEntry.label} Photos`}
            </span>
            <input
              type="file"
              multiple
              data-testid="reference-photo-file-input"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploadingPhotos}
              onChange={(e) => {
                void handleReferencePhotosUpload(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>

        {activePhotos.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
            No {activeEntry.label.toLowerCase()} photos uploaded yet. Upload 1+ product images above
            to enable guided AI mockup placement for this zone.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-4">
            {activePhotos.map((photo) => (
              <div
                key={photo.id}
                data-testid="reference-photo-card"
                className="group relative overflow-hidden rounded-lg border border-slate-800 bg-slate-950/80"
              >
                <img
                  src={`/api/creative/reference-photos/${encodeURIComponent(photo.id)}/image`}
                  alt={photo.label}
                  className="h-36 w-full bg-slate-900 object-cover"
                />
                <div className="space-y-1 p-2.5 text-[11px]">
                  <p className="truncate font-medium text-white" title={photo.label}>
                    {photo.label}
                  </p>
                  <div className="flex items-center justify-between gap-1 text-slate-400">
                    <span>
                      {photo.widthPx}&times;{photo.heightPx}
                      {photo.photoRole === 'COLORWAY_EXACT' && photo.colorSlug
                        ? ` · ${photo.colorSlug}`
                        : ''}
                    </span>
                    <button
                      type="button"
                      disabled={deletingPhotoId === photo.id}
                      onClick={() => void handleRemoveReferencePhoto(photo.id)}
                      className="text-rose-300 hover:text-rose-200 disabled:opacity-50"
                    >
                      {deletingPhotoId === photo.id ? '...' : 'Remove'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {patternedColors.length > 0 ? (
          <div
            data-testid="patterned-colorways-panel"
            className="space-y-3 rounded-lg border border-amber-700/40 bg-slate-950/70 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-amber-200">
                  Specialty &amp; Patterned Colors ({patternedColors.length})
                </h4>
                <p className="text-[11px] text-slate-400">
                  Upload an exact photo, upload a fabric swatch, or synthesize a cached patterned
                  blank from your {activeEntry.label} base photo for higher fidelity.
                </p>
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {patternedColors.map((pc) => {
                const exactPhoto = activeExactBySlug.get(pc.slug);
                const swatchPhoto = familySwatchesBySlug.get(pc.slug);
                const canSynthesize =
                  Boolean(activeBasePhoto) && (Boolean(swatchPhoto) || Boolean(pc.contrastSpec));
                const badgeLabel = exactPhoto
                  ? 'Exact Photo'
                  : swatchPhoto
                    ? 'Swatch Ready'
                    : pc.contrastSpec
                      ? 'Auto Contrast'
                      : 'Needs Swatch';

                return (
                  <div
                    key={pc.slug}
                    data-testid={`patterned-color-card-${pc.slug}`}
                    className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {swatchPhoto ? (
                          <img
                            src={`/api/creative/reference-photos/${encodeURIComponent(swatchPhoto.id)}/image`}
                            alt={pc.name}
                            className="h-5 w-5 shrink-0 rounded-full border border-slate-600 object-cover"
                          />
                        ) : (
                          <span
                            className="h-5 w-5 shrink-0 rounded-full border border-slate-600"
                            style={
                              pc.contrastSpec
                                ? {
                                    background: `linear-gradient(90deg, ${pc.contrastSpec.bodyHex} 50%, ${pc.contrastSpec.accentHex} 50%)`,
                                  }
                                : { backgroundColor: pc.hex }
                            }
                          />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{pc.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {pc.patternSubtype ?? 'PATTERNED'}
                            {pc.contrastSpec ? ` · ${pc.contrastSpec.accentZone}` : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          exactPhoto
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : swatchPhoto || pc.contrastSpec
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {badgeLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="cursor-pointer rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-emerald-500">
                        <span>Exact Photo</span>
                        <input
                          type="file"
                          data-testid={`exact-photo-input-${pc.slug}`}
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingPhotos}
                          onChange={(e) => {
                            void handleReferencePhotosUpload(e.target.files, {
                              photoRole: 'COLORWAY_EXACT',
                              colorSlug: pc.slug,
                              colorName: pc.name,
                              patternSubtype: pc.patternSubtype,
                            });
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                      <label className="cursor-pointer rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-sky-500">
                        <span>{swatchPhoto ? 'Replace Swatch' : 'Upload Swatch'}</span>
                        <input
                          type="file"
                          data-testid={`pattern-swatch-input-${pc.slug}`}
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingPhotos}
                          onChange={(e) => {
                            void handleReferencePhotosUpload(e.target.files, {
                              photoRole: 'PATTERN_SWATCH',
                              colorSlug: pc.slug,
                              colorName: pc.name,
                              patternSubtype: pc.patternSubtype,
                            });
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        data-testid={`synthesize-blank-btn-${pc.slug}`}
                        disabled={!canSynthesize || synthesizingColorSlug === pc.slug}
                        onClick={() => void handleSynthesizePatternedBlank(pc)}
                        className="rounded border border-emerald-700/70 bg-emerald-950/50 px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:border-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {synthesizingColorSlug === pc.slug
                          ? 'Synthesizing...'
                          : 'Generate Patterned Blank'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      {/* Part 2: Print Placement & Size Guides (PDF / Image) */}
      <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-white">
                2. Print Placement &amp; Size Guides ({activeGuides.length})
              </h3>
              <span
                data-testid="zone-spec-provenance-badge"
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${activeProvenanceBadge.className}`}
              >
                {activeProvenanceBadge.label}
              </span>
              <span
                data-testid="zone-risk-tier-badge"
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${activeRiskBadge.className}`}
              >
                {activeRiskBadge.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Upload one or more PDF or image guides showing where prints go and in what sizes.
              Gemini reads both your guides and photos to position artwork accurately.
            </p>
          </div>
          <label className="cursor-pointer rounded-lg border border-sky-700/70 bg-sky-950/40 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:border-sky-500">
            <span>{parsingSpecs ? 'Parsing Guides...' : '+ Upload Print Guides (PDF / IMG)'}</span>
            <input
              type="file"
              multiple
              data-testid="print-spec-file-input"
              accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
              disabled={parsingSpecs}
              onChange={(e) => {
                void handlePrintGuidesUpload(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>

        {activeGuides.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {activeGuides.map((guide) => (
              <div
                key={guide.id}
                data-testid="print-guide-card"
                className="flex gap-3 rounded-lg border border-slate-800 bg-slate-950/80 p-3"
              >
                <img
                  src={toBffCreativeUrl(guide.previewUrl) ?? ''}
                  alt={guide.sourceFilename}
                  className="h-20 w-20 shrink-0 rounded border border-slate-800 bg-white object-contain"
                />
                <div className="min-w-0 flex-1 space-y-1 text-[11px]">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-semibold text-white" title={guide.sourceFilename}>
                      {guide.sourceFilename}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleRemoveGuide(guide.id)}
                      className="shrink-0 text-rose-300 hover:text-rose-200"
                    >
                      Remove
                    </button>
                  </div>
                  <p className="text-sky-300">
                    {guide.detectedAreas
                      .map(
                        (a) =>
                          `${placementLabel(a.placement)}: ${a.widthInches}×${a.heightInches} in (${a.widthCm}×${a.heightCm} cm)`,
                      )
                      .join(' · ')}
                  </p>
                  {guide.parserNotes.length > 0 ? (
                    <details className="text-slate-400">
                      <summary className="cursor-pointer text-[10px] text-slate-400 hover:text-slate-200">
                        Parser details ({guide.confidence} confidence)
                      </summary>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {guide.parserNotes.join(' · ')}
                      </p>
                    </details>
                  ) : null}
                  {guide.detectedAreas.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => handleSyncDetectedAreas(guide)}
                      className="rounded border border-sky-600/60 px-2 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-900/40"
                    >
                      Sync All {guide.detectedAreas.length} Detected Sides
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            data-testid="missing-print-guide-callout"
            className="space-y-3 rounded-lg border border-amber-700/40 bg-slate-950/75 p-4 text-xs"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl space-y-1">
                <p className="font-semibold text-amber-200">
                  No supplier printing guide attached for {activeEntry.label}
                </p>
                <p className="text-[11px] text-slate-300">
                  {getAnatomicalPlacementGuidanceClient(
                    category,
                    activeZone.placement,
                    activeZone.visualCalibration?.region.anchorMode,
                  )}
                </p>
                {activeRiskTier !== 'TIER_1_PLATEN' ? (
                  <p className="text-[11px] text-rose-300">
                    {activeRiskTier === 'TIER_3_STRUCTURAL'
                      ? 'Tier 3 structural blank: attach an official supplier dieline or verify a physical calibration sample before publishing live offers.'
                      : 'Tier 2 geometry-sensitive blank: visually mark the print area & exclusion zones (handle, camera cutout, seam) and validate with a sample before live launch.'}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="open-visual-calibrator-btn"
                  disabled={activePhotos.length === 0}
                  title={
                    activePhotos.length === 0
                      ? `Upload a ${activeEntry.label} reference photo in Section 1 first`
                      : undefined
                  }
                  onClick={() => {
                    const opening = !showVisualCalibrator;
                    if (opening && !activeZone.visualCalibration && activeBasePhoto) {
                      const seeded = buildDefaultVisualCalibration(
                        activeBasePhoto.id,
                        category,
                        activeZone.placement,
                      );
                      ensureZoneInTemplate(activeZone.placement, {
                        visualCalibration: seeded,
                        specProvenance: 'VISUAL_CALIBRATED',
                        riskTier: activeRiskTier,
                      });
                    }
                    setShowVisualCalibrator(opening);
                  }}
                  className="shrink-0 rounded-lg border border-cyan-600/70 bg-cyan-950/50 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {showVisualCalibrator
                    ? 'Hide Visual Calibrator'
                    : activeZone.visualCalibration
                      ? 'Edit Visual Print Area'
                      : 'Mark Print Area Visually'}
                </button>

                <button
                  type="button"
                  data-testid="download-calibration-grid-btn"
                  disabled={downloadingGrid}
                  onClick={() => void handleDownloadCalibrationGrid()}
                  className="shrink-0 rounded-lg border border-indigo-600/70 bg-indigo-950/50 px-3 py-1.5 text-[11px] font-semibold text-indigo-200 hover:border-indigo-400 disabled:opacity-50"
                >
                  {downloadingGrid ? 'Rendering Grid...' : 'Download Calibration Grid (300 DPI PNG)'}
                </button>

                <button
                  type="button"
                  data-testid="open-sample-verification-btn"
                  onClick={() => setShowSampleModal(true)}
                  className="shrink-0 rounded-lg border border-emerald-600/70 bg-emerald-950/50 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:border-emerald-400"
                >
                  {activeZone.latestSampleVerification
                    ? 'Update Sample Verification'
                    : 'Log Sample Verification'}
                </button>

                <button
                  type="button"
                  data-testid="copy-supplier-inquiry-btn"
                  onClick={() => void handleCopySupplierInquiry()}
                  className="shrink-0 rounded-lg border border-slate-600 bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-slate-400"
                >
                  Copy Supplier Spec Inquiry
                </button>
              </div>
            </div>

            {activeZone.latestSampleVerification ? (
              <div
                data-testid="sample-verification-summary"
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-700/50 bg-emerald-950/30 px-3 py-2 text-[11px] text-emerald-200"
              >
                <span>
                  <strong>Sample Verified:</strong>{' '}
                  {activeZone.latestSampleVerification.measuredWidthInches}&times;
                  {activeZone.latestSampleVerification.measuredHeightInches}&Prime;
                  {activeZone.latestSampleVerification.sampleOrderRef
                    ? ` · Order ${activeZone.latestSampleVerification.sampleOrderRef}`
                    : ''}
                  {activeZone.latestSampleVerification.notes
                    ? ` — ${activeZone.latestSampleVerification.notes}`
                    : ''}
                </span>
                <span className="text-[10px] text-emerald-300/80">
                  by {activeZone.latestSampleVerification.verifiedBy}
                </span>
              </div>
            ) : null}

            {copiedInquiryText ? (
              <div className="space-y-1.5 rounded border border-slate-700 bg-slate-900/90 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-200">
                    Supplier Spec Inquiry Template
                  </span>
                  <button
                    type="button"
                    onClick={() => setCopiedInquiryText(null)}
                    className="text-[10px] text-slate-400 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
                <pre
                  data-testid="supplier-inquiry-preview"
                  className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-2 font-mono text-[10px] text-slate-300"
                >
                  {copiedInquiryText}
                </pre>
              </div>
            ) : null}

            {loadingSuggestions ? (
              <p className="text-[11px] text-slate-400">
                Checking library for matching reusable print guides...
              </p>
            ) : suggestions.length > 0 ? (
              <div
                data-testid="print-spec-suggestions-panel"
                className="space-y-2 rounded border border-sky-800/50 bg-sky-950/20 p-3"
              >
                <p className="text-[11px] font-semibold text-sky-200">
                  Matching Reusable Print Guides ({suggestions.length})
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {suggestions.map((suggestion) => {
                    const confBadge = formatMatchConfidenceBadge(suggestion.matchConfidence);
                    return (
                      <div
                        key={suggestion.spec.id}
                        data-testid="print-spec-suggestion-card"
                        className="flex items-center justify-between gap-3 rounded border border-slate-800 bg-slate-950/80 p-2.5"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${confBadge.className}`}
                            >
                              {confBadge.label}
                            </span>
                            <span className="truncate text-[11px] font-medium text-white">
                              {suggestion.spec.sourceFilename}
                            </span>
                          </div>
                          <p className="truncate text-[10px] text-slate-400">
                            {suggestion.matchReason}
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="reuse-print-spec-btn"
                          onClick={() => handleReuseSuggestedSpec(suggestion)}
                          className="shrink-0 rounded border border-sky-600/70 bg-sky-950/50 px-2.5 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-900/60"
                        >
                          Reuse This Guide
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {showVisualCalibrator && activePhotos.length > 0 ? (
              <VisualPrintZoneCalibrator
                photos={activePhotos}
                category={category}
                placement={activeZone.placement}
                widthInches={activeZone.widthInches}
                heightInches={activeZone.heightInches}
                value={activeZone.visualCalibration}
                onChange={(nextCal) =>
                  ensureZoneInTemplate(activeZone.placement, {
                    visualCalibration: nextCal,
                    specProvenance: derivePrintSpecProvenanceClient({
                      printSpecIds: activeSpecIds,
                      legacyPrintSpecId: activeZone.printSpecId ?? null,
                      hasVisualCalibration: Boolean(nextCal),
                    }),
                    riskTier: activeRiskTier,
                  })
                }
              />
            ) : null}
          </div>
        )}

        {/* Physical Print Size & Placement Notes */}
        <div className="space-y-3 border-t border-slate-800 pt-4">
          <div className="grid gap-3 sm:grid-cols-12">
            <label className="text-xs text-slate-300 sm:col-span-3">
              Width (in)
              <input
                type="number"
                step="0.1"
                min="0.5"
                value={activeZone.widthInches}
                onChange={(e) => {
                  const nextW = Math.max(0.5, Number(e.target.value) || 0.5);
                  const demoteSample =
                    activeZone.specProvenance === 'SAMPLE_VERIFIED' && activeGuides.length === 0;
                  ensureZoneInTemplate(activeZone.placement, {
                    widthInches: nextW,
                    ...(demoteSample || (activeGuides.length === 0 && !activeZone.visualCalibration)
                      ? {
                          specProvenance: 'MANUAL_ESTIMATE',
                          latestSampleVerification: null,
                          riskTier: activeRiskTier,
                        }
                      : {}),
                  });
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300 sm:col-span-3">
              Height (in)
              <input
                type="number"
                step="0.1"
                min="0.5"
                value={activeZone.heightInches}
                onChange={(e) => {
                  const nextH = Math.max(0.5, Number(e.target.value) || 0.5);
                  const demoteSample =
                    activeZone.specProvenance === 'SAMPLE_VERIFIED' && activeGuides.length === 0;
                  ensureZoneInTemplate(activeZone.placement, {
                    heightInches: nextH,
                    ...(demoteSample || (activeGuides.length === 0 && !activeZone.visualCalibration)
                      ? {
                          specProvenance: 'MANUAL_ESTIMATE',
                          latestSampleVerification: null,
                          riskTier: activeRiskTier,
                        }
                      : {}),
                  });
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300 sm:col-span-6">
              Placement Instructions (for AI)
              <input
                type="text"
                data-testid="placement-notes-input"
                value={activeZone.placementNotes ?? ''}
                onChange={(e) =>
                  ensureZoneInTemplate(activeZone.placement, {
                    placementNotes: e.target.value || null,
                  })
                }
                placeholder="e.g. Centered on upper chest, 3 in below collar"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowAdvancedSpecs((prev) => !prev)}
              className="text-[11px] font-medium text-slate-400 hover:text-slate-200"
            >
              {showAdvancedSpecs ? 'Hide' : 'Show'} advanced print specs ({activeZone.minDpi} DPI ·{' '}
              {Math.round(activeZone.widthInches * activeZone.minDpi)}&times;
              {Math.round(activeZone.heightInches * activeZone.minDpi)} px min)
            </button>
            {showAdvancedSpecs ? (
              <div className="mt-2 grid gap-3 sm:grid-cols-6">
                <label className="text-xs text-slate-300 sm:col-span-2">
                  Min DPI
                  <input
                    type="number"
                    min={300}
                    step={10}
                    value={activeZone.minDpi}
                    onChange={(e) =>
                      ensureZoneInTemplate(activeZone.placement, {
                        minDpi: Math.max(300, Math.round(Number(e.target.value) || 300)),
                      })
                    }
                    className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                  />
                </label>
                <div className="flex flex-col justify-end text-xs text-slate-400 sm:col-span-2">
                  <span className="rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5">
                    Min:{' '}
                    <strong className="text-emerald-300">
                      {Math.round(activeZone.widthInches * activeZone.minDpi)}&times;
                      {Math.round(activeZone.heightInches * activeZone.minDpi)}
                    </strong>
                  </span>
                </div>
                {activeSafeMarginEval.unverifiedSafeMarginApplied ? (
                  <div className="flex flex-col justify-end text-xs text-amber-200 sm:col-span-2">
                    <span className="rounded border border-amber-700/50 bg-amber-950/30 px-2.5 py-1.5">
                      Safe margin: {activeSafeMarginEval.effectiveSafeMarginPx} px (+50% unverified
                      buffer)
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Part 3: Preview Mockups (Optional) */}
      <section
        data-testid="guided-mockup-studio"
        className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-white">
                3. Preview Mockups
              </h3>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                Optional
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Test how an artwork looks on your uploaded photos and chosen colors. You can skip
              this and click Next anytime.
            </p>
          </div>
          <label className="cursor-pointer rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500">
            <span>{uploadingArtwork ? 'Uploading Artwork...' : '+ Upload New Artwork'}</span>
            <input
              type="file"
              data-testid="inline-artwork-upload-input"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploadingArtwork}
              onChange={(e) => {
                void handleInlineArtworkUpload(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>

        <label className="block text-xs text-slate-300">
          Test Artwork
          <select
            aria-label="Artwork for Mockup"
            value={selectedArtworkId}
            onChange={(e) => setSelectedArtworkId(e.target.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
          >
            {artworks.length === 0 ? (
              <option value="">No artworks yet — upload one above</option>
            ) : null}
            {artworks.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title} ({a.widthPx}&times;{a.heightPx})
              </option>
            ))}
          </select>
        </label>

        {!activeIsVerified &&
        selectedArtwork &&
        (selectedArtwork.hardBorderNearEdgeWarning || selectedArtwork.opaqueBackgroundWarning) ? (
          <div
            data-testid="artwork-preflight-warning-banner"
            className="rounded-lg border border-amber-600/60 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-200"
          >
            <strong>Unverified Spec Pre-Flight Advisory:</strong>{' '}
            {selectedArtwork.hardBorderNearEdgeWarning
              ? 'Artwork has solid opaque pixels near the outer 2% border — rectangular frames may look misaligned under supplier trim/platen drift. '
              : ''}
            {selectedArtwork.opaqueBackgroundWarning
              ? 'Artwork lacks substantial transparent margins (DTG rectangular print box risk). '
              : ''}
            Expanded safe-zone margin ({activeSafeMarginEval.effectiveSafeMarginPx} px, +50%
            buffer) is recommended until a supplier guide or sample is verified.
          </div>
        ) : null}

        {/* Sides to Preview (only sides with photos are clickable) */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-300">
              Sides to Preview
            </span>
            <button
              type="button"
              onClick={() => {
                const withPhotos = allDisplayZones
                  .filter(
                    (e) => getZonePhotoIds(e.zone, referencePhotos, externalFamilyKey).length > 0,
                  )
                  .map((e) => e.placement);
                if (withPhotos.length > 0) setSelectedMockupPlacements(withPhotos);
              }}
              className="text-[11px] text-emerald-400 hover:underline"
            >
              Select All Ready Sides
            </button>
          </div>
          <div className="flex flex-wrap gap-2" data-testid="mockup-side-selector">
            {allDisplayZones.map((entry) => {
              const photoCount = getZonePhotoIds(
                entry.zone,
                referencePhotos,
                externalFamilyKey,
              ).length;
              const checked = selectedMockupPlacements.includes(entry.placement);
              const disabled = photoCount === 0;
              return (
                <button
                  key={entry.placement}
                  type="button"
                  disabled={disabled}
                  title={disabled ? `Upload a ${entry.label} photo in Section 1 first` : undefined}
                  data-testid={`mockup-side-chip-${entry.placement}`}
                  onClick={() => toggleMockupPlacement(entry.placement)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
                    disabled
                      ? 'cursor-not-allowed border-slate-800 bg-slate-950/40 text-slate-600'
                      : checked
                        ? 'border-emerald-500 bg-emerald-950/50 text-white'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500'
                  }`}
                >
                  <span>{entry.label}</span>
                  <span className="text-[10px] opacity-75">
                    ({photoCount > 0 ? `${photoCount} photo` : 'needs photo'})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Multi-Select Product Colorways */}
        {distinctColors.length > 0 ? (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300">
                Colors ({selectedColorSlugs.length} selected)
              </span>
              <button
                type="button"
                onClick={() => setSelectedColorSlugs(distinctColors.slice(0, 6).map((c) => c.slug))}
                className="text-[11px] text-emerald-400 hover:underline"
              >
                Select All Colors
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2" data-testid="mockup-color-selector">
              <button
                type="button"
                data-testid="mockup-color-chip-original"
                onClick={() => toggleColorSlug('original')}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                  selectedColorSlugs.includes('original')
                    ? 'border-emerald-500 bg-emerald-950/50 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                }`}
              >
                Original
              </button>
              {distinctColors.slice(0, 12).map((c) => {
                const active = selectedColorSlugs.includes(c.slug);
                const swatch = familySwatchesBySlug.get(c.slug);
                const exact = activeExactBySlug.get(c.slug);
                const patternTag =
                  c.textilePattern === 'PATTERNED'
                    ? exact
                      ? 'Exact'
                      : swatch
                        ? 'Swatch'
                        : c.contrastSpec
                          ? 'Contrast'
                          : 'No swatch'
                    : null;
                return (
                  <button
                    key={c.slug}
                    type="button"
                    title={c.name}
                    data-testid={`mockup-color-chip-${c.slug}`}
                    onClick={() => toggleColorSlug(c.slug)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-950/50 text-white'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {swatch ? (
                      <img
                        src={`/api/creative/reference-photos/${encodeURIComponent(swatch.id)}/image`}
                        alt=""
                        className="h-3 w-3 rounded-full border border-slate-500 object-cover"
                      />
                    ) : (
                      <span
                        className="h-3 w-3 rounded-full border border-slate-500"
                        style={
                          c.contrastSpec
                            ? {
                                background: `linear-gradient(90deg, ${c.contrastSpec.bodyHex} 50%, ${c.contrastSpec.accentHex} 50%)`,
                              }
                            : { backgroundColor: c.hex }
                        }
                      />
                    )}
                    <span className="max-w-[80px] truncate">{c.name}</span>
                    {patternTag ? (
                      <span className="rounded bg-slate-800 px-1 text-[9px] text-slate-300">
                        {patternTag}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowSceneOptions((prev) => !prev)}
              className="text-[11px] font-medium text-slate-400 hover:text-slate-200"
            >
              {showSceneOptions ? 'Hide' : 'Customize'} scene &amp; prompt (optional)
            </button>
            <button
              type="button"
              data-testid="generate-guided-mockup-btn"
              disabled={generatingMockups || (!selectedArtworkId && artworks.length === 0)}
              onClick={() => void handleGenerateMockups()}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {generatingMockups ? 'Generating Mockup...' : 'Place Artwork & Generate Mockup'}
            </button>
          </div>

          {showSceneOptions ? (
            <div className="grid gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 md:grid-cols-3">
              <label className="text-xs text-slate-300">
                Scene Style
                <select
                  aria-label="Scene Style"
                  value={scenePreset}
                  onChange={(e) => setScenePreset(e.target.value as '' | MockupScenePreset)}
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {SCENE_OPTIONS.map((opt) => (
                    <option key={opt.value || 'match'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-slate-300">
                Output Quality
                <select
                  aria-label="Output Quality"
                  value={outputQuality}
                  onChange={(e) => setOutputQuality(e.target.value as GuidedOutputQuality)}
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="STANDARD_2K">Standard 2K (Nano Banana 2.1)</option>
                  <option value="HERO_PRO">Hero Pro 2K (Nano Banana Pro)</option>
                </select>
              </label>
              <label className="text-xs text-slate-300">
                Optional Styling Prompt
                <input
                  type="text"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g. Soft studio daylight, keep subtle vintage fabric grain"
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </label>
            </div>
          ) : null}
        </div>

        {generatedMockups.length > 0 ? (
          <div className="space-y-3 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">
                Generated Mockups ({generatedMockups.length})
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  className="text-[11px] font-medium text-sky-300 hover:underline"
                >
                  Inspect All Full Size ({generatedMockups.length}) &rarr;
                </button>
                <button
                  type="button"
                  data-testid="clear-guided-mockups-btn"
                  onClick={() => setGeneratedMockups([])}
                  className="text-[11px] text-rose-300 hover:text-rose-200 hover:underline"
                >
                  Clear all
                </button>
              </div>
            </div>
            <div data-testid="guided-mockup-gallery" className="grid gap-4 sm:grid-cols-2">
              {generatedMockups.map((item, idx) => {
                const dataUrl = `data:${item.response.mimeType};base64,${item.response.previewBase64}`;
                return (
                  <div
                    key={item.id}
                    data-testid="guided-mockup-card"
                    className="group space-y-2 rounded-lg border border-slate-800 bg-slate-950/80 p-3"
                  >
                    <button
                      type="button"
                      data-testid="guided-mockup-open-lightbox-btn"
                      aria-label={`View full size ${placementLabel(item.placement)} mockup (${item.colorLabel})`}
                      onClick={() => setLightboxIndex(idx)}
                      className="relative block h-64 w-full cursor-zoom-in overflow-hidden rounded border border-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    >
                      <img
                        data-testid="guided-mockup-preview-img"
                        src={dataUrl}
                        alt={`Generated ${placementLabel(item.placement)} mockup (${item.colorLabel})`}
                        className="h-full w-full object-contain transition duration-200 group-hover:scale-[1.02]"
                      />
                      <span className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-max rounded-full bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow backdrop-blur transition group-hover:opacity-100">
                        ⤢ View Full Size
                      </span>
                    </button>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                      <div className="flex items-center gap-1.5">
                        {item.colorHex ? (
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-slate-500"
                            style={{ backgroundColor: item.colorHex }}
                          />
                        ) : null}
                        <span>
                          <strong className="text-white">{placementLabel(item.placement)}</strong>{' '}
                          &bull; {item.colorLabel} &bull; {item.response.referencePhotoCount}{' '}
                          photo(s), {item.response.printGuideCount} guide(s)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.response.usedSyntheticGuide ? (
                          <span
                            data-testid="synthetic-guide-badge"
                            className="rounded border border-cyan-500/40 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200"
                          >
                            Synthetic Guide
                          </span>
                        ) : null}
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          {item.response.engine}
                        </span>
                        <a
                          href={dataUrl}
                          download={`mockup-${item.placement}.webp`}
                          className="text-sky-300 hover:underline"
                        >
                          Download
                        </a>
                        <button
                          type="button"
                          data-testid="remove-guided-mockup-btn"
                          onClick={() =>
                            setGeneratedMockups((prev) => prev.filter((m) => m.id !== item.id))
                          }
                          className="text-rose-300 hover:text-rose-200 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      <SampleVerificationModal
        isOpen={showSampleModal}
        templateId={templateId}
        placement={activeZone.placement}
        defaultWidthInches={activeZone.widthInches}
        defaultHeightInches={activeZone.heightInches}
        referencePhotos={activePhotos}
        onEnsureTemplateSaved={onEnsureTemplateSaved ?? (async () => null)}
        onClose={() => setShowSampleModal(false)}
        onVerified={handleSampleVerified}
      />

      <MockupLightbox
        items={guidedLightboxItems}
        activeIndex={lightboxIndex}
        canOperate={true}
        onClose={() => setLightboxIndex(null)}
        onNavigate={(nextIdx) => setLightboxIndex(nextIdx)}
        onDelete={(id) => {
          setGeneratedMockups((prev) => {
            const next = prev.filter((m) => m.id !== id);
            if (next.length === 0) {
              setLightboxIndex(null);
            } else if (lightboxIndex !== null && lightboxIndex >= next.length) {
              setLightboxIndex(next.length - 1);
            }
            return next;
          });
        }}
      />
    </div>
  );
}

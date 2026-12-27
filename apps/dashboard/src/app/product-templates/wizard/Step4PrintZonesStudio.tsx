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
import { Columns3, Rows3 } from 'lucide-react';
import { MockupLightbox, type LightboxMockupItem } from '@/components/MockupLightbox';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable';
import { cn } from '@/lib/utils';
import { slugifyFilename } from '@/lib/merchandising-ui-helpers';
import {
  classifyPrintSpecRiskTierClient,
  derivePrintSpecProvenanceClient,
  evaluateUnverifiedSafeMarginPxClient,
  isVerifiedPrintSpecProvenanceClient,
} from '@/lib/print-spec-policy-client';
import { SampleVerificationModal } from './SampleVerificationModal';
import { GuidedMockupPreviewPanel } from './studio/GuidedMockupPreviewPanel';
import { PrintZoneSpecsAndCalibrationPanel } from './studio/PrintZoneSpecsAndCalibrationPanel';
import { ReferencePhotosAndPatternsPanel } from './studio/ReferencePhotosAndPatternsPanel';
import {
  buildSupplierSpecInquiryText,
  extractDistinctColors,
  extractManufacturerMeta,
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

  const [studioLayoutMode, setStudioLayoutMode] = useState<'split' | 'stacked'>('split');
  const [isWideViewport, setIsWideViewport] = useState(true);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(min-width: 1280px)');
    const sync = () => setIsWideViewport(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  const useThreePane = studioLayoutMode === 'split' && isWideViewport;

  const readySideLabels = allDisplayZones
    .filter((e) => getZonePhotoIds(e.zone, referencePhotos, externalFamilyKey).length > 0)
    .map((e) => e.label);

  const photosPanel = (
    <ReferencePhotosAndPatternsPanel
      activeLabel={activeEntry.label}
      sourceCodes={activeEntry.sourceCodes}
      activePhotos={activePhotos}
      activeBasePhoto={activeBasePhoto}
      patternedColors={patternedColors}
      activeExactBySlug={activeExactBySlug}
      familySwatchesBySlug={familySwatchesBySlug}
      uploadingPhotos={uploadingPhotos}
      deletingPhotoId={deletingPhotoId}
      synthesizingColorSlug={synthesizingColorSlug}
      onUploadPhotos={handleReferencePhotosUpload}
      onDeletePhoto={handleRemoveReferencePhoto}
      onSynthesizePatternedBlank={handleSynthesizePatternedBlank}
    />
  );

  const specsPanel = (
    <PrintZoneSpecsAndCalibrationPanel
      category={category}
      activeLabel={activeEntry.label}
      activeZone={activeZone}
      activePhotos={activePhotos}
      activeBasePhoto={activeBasePhoto}
      activeGuides={activeGuides}
      activeSpecIds={activeSpecIds}
      activeRiskTier={activeRiskTier}
      activeProvenanceBadge={activeProvenanceBadge}
      activeRiskBadge={activeRiskBadge}
      activeSafeMarginEval={activeSafeMarginEval}
      parsingSpecs={parsingSpecs}
      showVisualCalibrator={showVisualCalibrator}
      downloadingGrid={downloadingGrid}
      copiedInquiryText={copiedInquiryText}
      loadingSuggestions={loadingSuggestions}
      suggestions={suggestions}
      showAdvancedSpecs={showAdvancedSpecs}
      onUploadGuides={handlePrintGuidesUpload}
      onRemoveGuide={handleRemoveGuide}
      onSyncDetectedAreas={handleSyncDetectedAreas}
      onToggleVisualCalibrator={setShowVisualCalibrator}
      onDownloadCalibrationGrid={handleDownloadCalibrationGrid}
      onOpenSampleModal={() => setShowSampleModal(true)}
      onCopySupplierInquiry={handleCopySupplierInquiry}
      onDismissInquiryText={() => setCopiedInquiryText(null)}
      onReuseSuggestedSpec={handleReuseSuggestedSpec}
      onToggleAdvancedSpecs={() => setShowAdvancedSpecs((prev) => !prev)}
      onUpdateZone={(placement, patch) => ensureZoneInTemplate(placement, patch)}
    />
  );

  const mockupsPanel = (
    <GuidedMockupPreviewPanel
      category={category}
      activeZone={activeZone}
      activeIsVerified={activeIsVerified}
      activeSafeMarginPx={activeSafeMarginEval.effectiveSafeMarginPx}
      artworks={artworks}
      selectedArtworkId={selectedArtworkId}
      selectedArtwork={selectedArtwork}
      uploadingArtwork={uploadingArtwork}
      allDisplayZones={allDisplayZones}
      getZonePhotoCount={(zone) =>
        getZonePhotoIds(zone, referencePhotos, externalFamilyKey).length
      }
      selectedMockupPlacements={selectedMockupPlacements}
      distinctColors={distinctColors}
      selectedColorSlugs={selectedColorSlugs}
      familySwatchesBySlug={familySwatchesBySlug}
      activeExactBySlug={activeExactBySlug}
      showSceneOptions={showSceneOptions}
      scenePreset={scenePreset}
      outputQuality={outputQuality}
      customPrompt={customPrompt}
      generatingMockups={generatingMockups}
      generatedMockups={generatedMockups}
      onUploadArtwork={handleInlineArtworkUpload}
      onChangeArtworkId={setSelectedArtworkId}
      onSelectAllReadySides={() => {
        const withPhotos = allDisplayZones
          .filter(
            (e) => getZonePhotoIds(e.zone, referencePhotos, externalFamilyKey).length > 0,
          )
          .map((e) => e.placement);
        if (withPhotos.length > 0) setSelectedMockupPlacements(withPhotos);
      }}
      onToggleMockupPlacement={toggleMockupPlacement}
      onSelectAllColors={() => setSelectedColorSlugs(distinctColors.slice(0, 6).map((c) => c.slug))}
      onToggleColorSlug={toggleColorSlug}
      onToggleSceneOptions={() => setShowSceneOptions((prev) => !prev)}
      onChangeScenePreset={setScenePreset}
      onChangeOutputQuality={setOutputQuality}
      onChangeCustomPrompt={setCustomPrompt}
      onGenerateMockups={handleGenerateMockups}
      onOpenLightbox={(i) => setLightboxIndex(i)}
      onClearMockups={() => setGeneratedMockups([])}
      onRemoveMockup={(id) =>
        setGeneratedMockups((prev) => prev.filter((m) => m.id !== id))
      }
    />
  );

  return (
    <div className="space-y-4">
      {/* Sticky Side / Print-Zone Switcher + Layout Mode Toggle */}
      <div className="sticky top-14 z-20 space-y-2.5 rounded-xl border border-border bg-card/95 p-3.5 shadow-md backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              Print Sides ({allDisplayZones.length})
            </span>
            <Badge variant="secondary" className="text-[10px]">
              {readySideLabels.length > 0
                ? `Photos ready: ${readySideLabels.join(', ')}`
                : 'Upload photos for Front or Back below'}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Studio pane layout"
              className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5"
            >
              <Button
                type="button"
                variant={studioLayoutMode === 'split' ? 'default' : 'ghost'}
                size="sm"
                data-testid="studio-layout-split"
                aria-pressed={studioLayoutMode === 'split'}
                onClick={() => setStudioLayoutMode('split')}
                className="h-7 gap-1 px-2 text-[11px]"
              >
                <Columns3 className="size-3.5" aria-hidden="true" />
                <span>3-Pane Studio</span>
              </Button>
              <Button
                type="button"
                variant={studioLayoutMode === 'stacked' ? 'default' : 'ghost'}
                size="sm"
                data-testid="studio-layout-stacked"
                aria-pressed={studioLayoutMode === 'stacked'}
                onClick={() => setStudioLayoutMode('stacked')}
                className="h-7 gap-1 px-2 text-[11px]"
              >
                <Rows3 className="size-3.5" aria-hidden="true" />
                <span>Stacked</span>
              </Button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loadingSupplierZones}
              onClick={() => void loadSupplierPrintZones()}
            >
              {loadingSupplierZones ? 'Refreshing...' : 'Refresh Sides'}
            </Button>
          </div>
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
                  aria-pressed={isTabActive}
                  onClick={() => handleSelectSideTab(entry.placement)}
                  className={cn(
                    'inline-flex min-h-8 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isTabActive
                      ? 'border-primary bg-accent text-accent-foreground shadow-xs'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'size-2 rounded-full',
                      photoCount > 0
                        ? 'bg-success'
                        : entry.isActiveInTemplate
                          ? 'bg-warning'
                          : 'bg-muted-foreground/50',
                    )}
                  />
                  <span>{entry.label}</span>
                  <span className="text-[10px] font-normal text-muted-foreground">
                    {photoCount} photo{photoCount === 1 ? '' : 's'}
                    {guideCount > 0
                      ? ` · ${guideCount} guide${guideCount === 1 ? '' : 's'}`
                      : entry.zone.visualCalibration
                        ? ' · visual'
                        : ''}
                  </span>
                  {!entry.isActiveInTemplate ? (
                    <Badge variant="secondary" className="text-[9px]">
                      Optional
                    </Badge>
                  ) : null}
                </button>
                {entry.isActiveInTemplate && safeZones.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${entry.label}`}
                    onClick={() => handleRemovePlacement(entry.placement)}
                    className="size-7 text-muted-foreground hover:text-destructive"
                  >
                    &times;
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/45 bg-destructive/10 px-4 py-2.5 text-xs text-foreground"
        >
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-success/45 bg-success/10 px-4 py-2.5 text-xs text-foreground"
        >
          {feedback}
        </div>
      ) : null}

      {/* Single-mount 3-Pane Resizable Studio OR Stacked Layout */}
      {useThreePane ? (
        <ResizablePanelGroup orientation="horizontal" className="min-h-[680px] items-stretch">
          <ResizablePanel defaultSize="28" minSize="20">
            <div className="h-full pr-1">{photosPanel}</div>
          </ResizablePanel>
          <ResizableHandle withHandle className="mx-1" />
          <ResizablePanel defaultSize="42" minSize="28">
            <div className="h-full px-1">{specsPanel}</div>
          </ResizablePanel>
          <ResizableHandle withHandle className="mx-1" />
          <ResizablePanel defaultSize="30" minSize="22">
            <div className="h-full pl-1">{mockupsPanel}</div>
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="space-y-4">
          {photosPanel}
          {specsPanel}
          {mockupsPanel}
        </div>
      )}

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

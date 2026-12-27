'use client';

import type {
  AdminSpecOverrideDto,
  ArtworkPackageDto,
  BlankCategory,
  CilqeProductTemplateDto,
  CilqeProductTemplateStatus,
  PrintSpecDocumentDto,
  ProductBundleDto,
  ProductOfferDto,
  ProductReferencePhotoDto,
  ProductSizeGuideDto,
  ProductTemplateDetailsDto,
  ProductTemplatePrintZoneDto,
  ProviderId,
  Role,
  StudioBlankBaseDto,
  TemplateVariantSnapshotDto,
} from '@cilqe/generated-types';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ProductFamilyVisual } from '@/components/ProductFamilyVisual';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Stepper } from '@/components/ui/stepper';
import {
  classifyPrintSpecRiskTierClient,
  derivePrintSpecProvenanceClient,
  evaluatePublishingEligibilityClient,
} from '@/lib/print-spec-policy-client';
import {
  Step1SupplierStep,
  type SelectedSupplierFamilyPayload,
} from './Step1SupplierStep';
import { Step2DetailsStep } from './Step2DetailsStep';
import { Step3SizeGuideStep } from './Step3SizeGuideStep';
import { Step4PrintZonesStudio } from './Step4PrintZonesStudio';
import { Step5ReviewStep } from './Step5ReviewStep';
import {
  deriveInitialPrintZones,
  extractDistinctColors,
  extractDistinctSizes,
  formatPublishingEligibilityBadge,
  placementLabel,
  seedSizeGuide,
  slugifyClient,
} from './wizard-helpers';

export interface ProductTemplateWizardClientProps {
  readonly initialTemplate: CilqeProductTemplateDto | null;
  readonly initialBases: readonly StudioBlankBaseDto[];
  readonly initialReferencePhotos?: readonly ProductReferencePhotoDto[];
  readonly initialPrintSpecs?: readonly PrintSpecDocumentDto[];
  readonly initialArtworks: readonly ArtworkPackageDto[];
  readonly initialBundles: readonly ProductBundleDto[];
  readonly userRoles: readonly Role[];
}

const STEPS = [
  { num: 1, title: 'Supplier Product' },
  { num: 2, title: 'Product Details' },
  { num: 3, title: 'Size Guide' },
  { num: 4, title: 'Images & Print Zones' },
  { num: 5, title: 'Review & Create' },
] as const;

export function ProductTemplateWizardClient({
  initialTemplate,
  initialBases,
  initialReferencePhotos = [],
  initialPrintSpecs = [],
  initialArtworks,
  initialBundles,
  userRoles,
}: ProductTemplateWizardClientProps) {
  const router = useRouter();
  const canOperate = userRoles.includes('operator') || userRoles.includes('admin');

  const [templateId, setTemplateId] = useState<string | null>(initialTemplate?.id ?? null);
  const [status, setStatus] = useState<CilqeProductTemplateStatus>(
    initialTemplate?.status ?? 'DRAFT',
  );
  const [step, setStep] = useState<number>(initialTemplate?.wizardStep ?? 1);

  const [provider, setProvider] = useState<ProviderId>(initialTemplate?.provider ?? 'gelato');
  const [catalogUid, setCatalogUid] = useState<string>(
    initialTemplate?.catalogUid ?? 't-shirts',
  );
  const [externalFamilyKey, setExternalFamilyKey] = useState<string>(
    initialTemplate?.externalFamilyKey ?? '',
  );
  const [familyName, setFamilyName] = useState<string>(initialTemplate?.familyName ?? '');
  const [brand, setBrand] = useState<string | null>(initialTemplate?.brand ?? null);
  const [printPlacementLabel, setPrintPlacementLabel] = useState<string | null>(
    initialTemplate?.printPlacementLabel ?? null,
  );
  const [fabricSummary, setFabricSummary] = useState<string | null>(
    initialTemplate?.fabricSummary ?? null,
  );
  const [familyAttributes, setFamilyAttributes] = useState<Record<string, string>>(
    initialTemplate?.familyAttributes ?? {},
  );
  const [variantAxes, setVariantAxes] = useState<string[]>(
    initialTemplate?.variantAxes ?? [],
  );
  const [variants, setVariants] = useState<TemplateVariantSnapshotDto[]>(
    initialTemplate?.variants ?? [],
  );

  const [category, setCategory] = useState<BlankCategory>(
    initialTemplate?.category ?? 't-shirt',
  );
  const [title, setTitle] = useState<string>(initialTemplate?.title ?? '');
  const [slug, setSlug] = useState<string | null>(initialTemplate?.slug ?? null);
  const [details, setDetails] = useState<ProductTemplateDetailsDto>(
    initialTemplate?.details ?? {},
  );
  const [sizeGuide, setSizeGuide] = useState<ProductSizeGuideDto>(
    initialTemplate?.sizeGuide ?? {
      unit: 'cm',
      columns: [],
      rows: [],
      diagramDataUrl: null,
      notes: null,
    },
  );
  const [printZones, setPrintZones] = useState<ProductTemplatePrintZoneDto[]>(
    initialTemplate?.printZones ?? [],
  );
  const [adminSpecOverride, setAdminSpecOverride] = useState<AdminSpecOverrideDto | null>(
    initialTemplate?.adminSpecOverride ?? null,
  );

  const studioBases = initialBases;
  const [referencePhotos, setReferencePhotos] = useState<ProductReferencePhotoDto[]>([
    ...initialReferencePhotos,
  ]);
  const [printSpecs, setPrintSpecs] = useState<PrintSpecDocumentDto[]>([...initialPrintSpecs]);
  const [artworks, setArtworks] = useState<ArtworkPackageDto[]>([...initialArtworks]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showStudioSidebar, setShowStudioSidebar] = useState(false);

  const allCalibratedBaseIds = useMemo(() => {
    const ids = new Set<string>();
    for (const pz of printZones) {
      for (const id of pz.studioBlankBaseIds) ids.add(id);
    }
    return [...ids];
  }, [printZones]);

  const allReferencePhotoIds = useMemo(() => {
    const ids = new Set<string>();
    for (const pz of printZones) {
      for (const id of pz.referencePhotoIds ?? []) ids.add(id);
    }
    return [...ids];
  }, [printZones]);

  const allPrintSpecIds = useMemo(() => {
    const ids = new Set<string>();
    for (const pz of printZones) {
      for (const id of pz.printSpecIds ?? []) ids.add(id);
      if (pz.printSpecId) ids.add(pz.printSpecId);
    }
    return [...ids];
  }, [printZones]);

  const primaryReferencePhoto = useMemo(
    () =>
      referencePhotos.find(
        (p) =>
          allReferencePhotoIds.includes(p.id) ||
          (externalFamilyKey && p.blankFamilyKey === externalFamilyKey),
      ) ?? null,
    [referencePhotos, allReferencePhotoIds, externalFamilyKey],
  );

  const primaryCalibratedBase = useMemo(
    () =>
      studioBases.find(
        (b) =>
          b.tintMode !== 'SVG' &&
          b.isActive !== false &&
          (allCalibratedBaseIds.includes(b.id) ||
            (externalFamilyKey && b.blankFamilyKey === externalFamilyKey)),
      ) ?? null,
    [studioBases, allCalibratedBaseIds, externalFamilyKey],
  );

  const distinctColors = useMemo(
    () => extractDistinctColors(variants, category, fabricSummary),
    [variants, category, fabricSummary],
  );
  const distinctSizes = useMemo(() => extractDistinctSizes(variants), [variants]);

  const liveEligibility = useMemo(() => {
    const fallbackRiskTier = classifyPrintSpecRiskTierClient({
      category,
      familyName,
      catalogUid,
      printPlacementLabel,
      familyAttributes,
    });
    return evaluatePublishingEligibilityClient({
      zones: printZones.map((pz) => ({
        placement: pz.placement,
        riskTier:
          pz.riskTier ??
          classifyPrintSpecRiskTierClient({
            category,
            familyName,
            catalogUid,
            printPlacementLabel,
            familyAttributes,
            placement: pz.placement,
          }),
        specProvenance: derivePrintSpecProvenanceClient({
          explicitProvenance: pz.specProvenance,
          printSpecIds: pz.printSpecIds ?? null,
          legacyPrintSpecId: pz.printSpecId ?? null,
          hasVisualCalibration: Boolean(pz.visualCalibration),
        }),
      })),
      fallbackRiskTier,
      adminSpecOverride,
    });
  }, [
    category,
    familyName,
    catalogUid,
    printPlacementLabel,
    familyAttributes,
    printZones,
    adminSpecOverride,
  ]);
  const liveEligibilityBadge = formatPublishingEligibilityBadge(
    liveEligibility.publishingEligibility,
  );

  function handleTemplateUpdatedFromServer(updated: CilqeProductTemplateDto) {
    setTemplateId(updated.id);
    setStatus(updated.status);
    setTitle(updated.title);
    setPrintZones(updated.printZones);
    setAdminSpecOverride(updated.adminSpecOverride ?? null);
  }

  function handleSelectFamily(payload: SelectedSupplierFamilyPayload) {
    setProvider(payload.provider);
    setCatalogUid(payload.catalogUid);
    setExternalFamilyKey(payload.externalFamilyKey);
    setFamilyName(payload.familyName);
    setCategory(payload.category);
    setBrand(payload.brand);
    setPrintPlacementLabel(payload.printPlacementLabel);
    setFabricSummary(payload.fabricSummary);
    setFamilyAttributes(payload.familyAttributes);
    setVariantAxes(payload.variantAxes);
    setVariants(payload.variants);

    // Pre-fill Step 2 copy cleanly on fresh template selection
    if (!title || title === familyName) {
      setTitle(payload.familyName);
      setSlug(slugifyClient(payload.familyName));
    }
    if (!details.bulletHighlights || details.bulletHighlights.length === 0) {
      const bullets: string[] = [];
      if (payload.fabricSummary) bullets.push(payload.fabricSummary);
      if (payload.brand) bullets.push(`Blank sourced from ${payload.brand}`);
      if (payload.printPlacementLabel) bullets.push(payload.printPlacementLabel);
      setDetails({
        ...details,
        bulletHighlights: bullets,
        careInstructions: details.careInstructions ?? [
          'Machine wash cold (30°C)',
          'Do not tumble dry',
        ],
      });
    }

    // Seed Step 3 size guide columns & any numeric dimension rows
    const sizes = extractDistinctSizes(payload.variants);
    setSizeGuide((prev) =>
      prev.rows.length > 0 && prev.columns.length > 0
        ? prev
        : seedSizeGuide(payload.category, sizes, payload.variants),
    );

    // Seed Step 4 placement tabs matching already calibrated bases if any
    setPrintZones((prev) => {
      if (prev.length > 0 && externalFamilyKey === payload.externalFamilyKey) return prev;
      const seeded = deriveInitialPrintZones({
        inferredCategory: payload.category,
        printPlacementLabel: payload.printPlacementLabel,
        familyAttributes: payload.familyAttributes,
      });
      return seeded.map((zone) => {
        const matchingBaseIds = studioBases
          .filter(
            (b) =>
              b.tintMode !== 'SVG' &&
              b.isActive !== false &&
              b.blankFamilyKey === payload.externalFamilyKey &&
              b.view.toLowerCase() === zone.view.toLowerCase(),
          )
          .map((b) => b.id);
        const matchingPhotoIds = referencePhotos
          .filter(
            (p) =>
              p.blankFamilyKey === payload.externalFamilyKey &&
              p.view.toLowerCase() === zone.view.toLowerCase(),
          )
          .map((p) => p.id);
        return {
          ...zone,
          studioBlankBaseIds: matchingBaseIds,
          referencePhotoIds: matchingPhotoIds,
          printSpecIds: [],
          placementNotes: null,
        };
      });
    });
  }

  function handleReferencePhotoUploaded(photo: ProductReferencePhotoDto) {
    setReferencePhotos((prev) => {
      const idx = prev.findIndex((p) => p.id === photo.id);
      if (idx === -1) return [photo, ...prev];
      const next = [...prev];
      next[idx] = photo;
      return next;
    });
  }

  function handleReferencePhotoDeleted(photoId: string) {
    setReferencePhotos((prev) => prev.filter((p) => p.id !== photoId));
  }

  function handlePrintSpecParsed(spec: PrintSpecDocumentDto) {
    setPrintSpecs((prev) => {
      const idx = prev.findIndex((s) => s.id === spec.id);
      if (idx === -1) return [spec, ...prev];
      const next = [...prev];
      next[idx] = spec;
      return next;
    });
  }

  function handleArtworkUploaded(artwork: ArtworkPackageDto) {
    setArtworks((prev) => {
      const idx = prev.findIndex((a) => a.id === artwork.id);
      if (idx === -1) return [artwork, ...prev];
      const next = [...prev];
      next[idx] = artwork;
      return next;
    });
  }

  async function persistTemplate(
    nextStatus: CilqeProductTemplateStatus,
    nextStep: number,
  ): Promise<CilqeProductTemplateDto | null> {
    if (!externalFamilyKey || !familyName) {
      setError('Select a supplier product in Step 1 before saving.');
      return null;
    }

    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const resolvedTitle = title.trim() || familyName.trim();
      const bodyPayload = {
        title: resolvedTitle,
        slug: slug ?? slugifyClient(resolvedTitle),
        status: nextStatus,
        wizardStep: nextStep,
        category,
        provider,
        catalogUid,
        externalFamilyKey,
        familyName,
        brand,
        printPlacementLabel,
        fabricSummary,
        familyAttributes,
        variantAxes,
        variants,
        details,
        sizeGuide,
        printZones,
        studioBlankBaseIds: allCalibratedBaseIds,
        referencePhotoIds: allReferencePhotoIds,
        printSpecIds: allPrintSpecIds,
      };

      const url = templateId
        ? `/api/merchandising/product-templates/${encodeURIComponent(templateId)}`
        : '/api/merchandising/product-templates';
      const method = templateId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'content-type': 'application/json',
          ...(method === 'POST'
            ? { 'idempotency-key': `tpl-create-${crypto.randomUUID()}` }
            : {}),
        },
        body: JSON.stringify(
          method === 'PATCH'
            ? {
                title: bodyPayload.title,
                slug: bodyPayload.slug,
                status: bodyPayload.status,
                wizardStep: bodyPayload.wizardStep,
                category: bodyPayload.category,
                familyName: bodyPayload.familyName,
                brand: bodyPayload.brand,
                printPlacementLabel: bodyPayload.printPlacementLabel,
                fabricSummary: bodyPayload.fabricSummary,
                familyAttributes: bodyPayload.familyAttributes,
                variantAxes: bodyPayload.variantAxes,
                variants: bodyPayload.variants,
                details: bodyPayload.details,
                sizeGuide: bodyPayload.sizeGuide,
                printZones: bodyPayload.printZones,
                studioBlankBaseIds: bodyPayload.studioBlankBaseIds,
                referencePhotoIds: bodyPayload.referencePhotoIds,
                printSpecIds: bodyPayload.printSpecIds,
              }
            : bodyPayload,
        ),
      });

      const body = (await res.json().catch(() => ({}))) as CilqeProductTemplateDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to save Product Template.');
        return null;
      }

      const wasNew = !templateId;
      setTemplateId(body.id);
      setStatus(body.status);
      setTitle(body.title);
      setPrintZones(body.printZones);
      setAdminSpecOverride(body.adminSpecOverride ?? null);
      setFeedback(
        body.status === 'ACTIVE'
          ? `Published Cilqe Product Template "${body.title}" (ACTIVE).`
          : `Saved draft "${body.title}" (Step ${nextStep}/5).`,
      );
      if (wasNew && typeof window !== 'undefined') {
        window.history.replaceState(null, '', `/product-templates/${encodeURIComponent(body.id)}`);
      }
      return body;
    } finally {
      setSaving(false);
    }
  }

  async function goToStep(targetStep: number) {
    if (targetStep < 1 || targetStep > 5) return;
    if (targetStep > 1 && !externalFamilyKey) {
      setError('Select a supplier product first in Step 1.');
      return;
    }
    setError(null);
    setStep(targetStep);
    if (canOperate && externalFamilyKey && templateId) {
      void persistTemplate(status, targetStep);
    }
  }

  async function handleStampOffer(country: string, currency: string, offerTitle: string) {
    if (!templateId) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/merchandising/product-templates/${encodeURIComponent(templateId)}/stamp`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ mode: 'offer', country, currency, title: offerTitle }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as ProductOfferDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(data.message ?? 'Failed to create Offer from template.');
        return;
      }
      router.push(`/offers/${encodeURIComponent(data.id)}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleStampBundle(input: {
    country: string;
    currency: string;
    bundleId?: string;
    newBundleTitle?: string;
  }) {
    if (!templateId) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/merchandising/product-templates/${encodeURIComponent(templateId)}/stamp`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            mode: 'bundle',
            country: input.country,
            currency: input.currency,
            ...(input.bundleId ? { bundleId: input.bundleId } : {}),
            ...(input.newBundleTitle ? { newBundleTitle: input.newBundleTitle } : {}),
            label: title || familyName,
            quantity: 1,
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as ProductBundleDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(data.message ?? 'Failed to add template to Bundle.');
        return;
      }
      router.push(`/bundles/${encodeURIComponent(data.id)}`);
    } finally {
      setSaving(false);
    }
  }

  const showSidebar = step !== 4 || showStudioSidebar;

  const stepperItems = [
    {
      num: 1,
      title: 'Supplier Product',
      summary: variants.length > 0 ? `${variants.length} SKUs` : 'Pick blank',
    },
    {
      num: 2,
      title: 'Product Details',
      summary: title.trim() ? 'Configured' : 'Title & copy',
    },
    {
      num: 3,
      title: 'Size Guide',
      summary:
        sizeGuide.rows.length > 0
          ? `${sizeGuide.rows.length} rows (${sizeGuide.unit})`
          : 'Optional',
    },
    {
      num: 4,
      title: 'Images & Print Zones',
      summary: `${printZones.length} zone${printZones.length === 1 ? '' : 's'}`,
    },
    {
      num: 5,
      title: 'Review & Create',
      summary: printZones.length > 0 ? liveEligibilityBadge.label : 'Ready',
    },
  ];

  return (
    <div className="space-y-5 pb-16">
      {/* Persistent Top Stepper Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <Link
            href="/product-templates"
            className="inline-flex min-h-6 items-center text-xs font-medium text-primary hover:underline"
          >
            &larr; Back to Product Templates
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {title.trim() || 'New Cilqe Product Template'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {step === 4 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="toggle-wizard-sidebar-btn"
              onClick={() => setShowStudioSidebar((v) => !v)}
              className="gap-1.5"
            >
              {showStudioSidebar ? (
                <>
                  <PanelRightClose className="size-3.5" aria-hidden="true" />
                  <span>Hide Summary Sidebar</span>
                </>
              ) : (
                <>
                  <PanelRightOpen className="size-3.5" aria-hidden="true" />
                  <span>Show Summary Sidebar</span>
                </>
              )}
            </Button>
          ) : null}
          {canOperate ? (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              data-testid="wizard-save-draft-btn"
              disabled={saving || !externalFamilyKey}
              onClick={() => void persistTemplate(status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT', step)}
            >
              {saving ? 'Saving...' : status === 'ACTIVE' ? 'Save Changes' : 'Save Draft'}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Accessible 5-Step Dice Stepper */}
      <Stepper
        steps={stepperItems}
        currentStep={step}
        ariaLabel="Product Template Wizard Steps"
        onStepSelect={(s) => void goToStep(s)}
      />

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/45 bg-destructive/10 px-4 py-3 text-xs text-foreground"
        >
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-success/45 bg-success/10 px-4 py-3 text-xs text-foreground"
        >
          {feedback}
        </div>
      ) : null}

      {/* Main Content + Optional Sticky Live Preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className={showSidebar ? 'space-y-5 lg:col-span-8' : 'space-y-5 lg:col-span-12'}>
          {step === 1 ? (
            <Step1SupplierStep
              provider={provider}
              catalogUid={catalogUid}
              externalFamilyKey={externalFamilyKey}
              familyName={familyName}
              category={category}
              brand={brand}
              printPlacementLabel={printPlacementLabel}
              fabricSummary={fabricSummary}
              familyAttributes={familyAttributes}
              variants={variants}
              onSelectFamily={handleSelectFamily}
              onChangeVariants={setVariants}
            />
          ) : null}

          {step === 2 ? (
            <Step2DetailsStep
              title={title}
              slug={slug}
              category={category}
              details={details}
              onChangeTitle={setTitle}
              onChangeSlug={setSlug}
              onChangeCategory={setCategory}
              onChangeDetails={setDetails}
            />
          ) : null}

          {step === 3 ? (
            <Step3SizeGuideStep
              category={category}
              variants={variants}
              sizeGuide={sizeGuide}
              onChangeSizeGuide={setSizeGuide}
            />
          ) : null}

          {step === 4 ? (
            <Step4PrintZonesStudio
              templateId={templateId}
              provider={provider}
              catalogUid={catalogUid}
              externalFamilyKey={externalFamilyKey}
              familyName={familyName || title}
              brand={brand}
              category={category}
              fabricSummary={fabricSummary}
              printPlacementLabel={printPlacementLabel}
              familyAttributes={familyAttributes}
              variants={variants}
              printZones={printZones}
              referencePhotos={referencePhotos}
              printSpecs={printSpecs}
              artworks={artworks}
              onChangePrintZones={setPrintZones}
              onReferencePhotoUploaded={handleReferencePhotoUploaded}
              onReferencePhotoDeleted={handleReferencePhotoDeleted}
              onPrintSpecParsed={handlePrintSpecParsed}
              onArtworkUploaded={handleArtworkUploaded}
              onEnsureTemplateSaved={async () => {
                const saved = await persistTemplate(status, 4);
                return saved?.id ?? null;
              }}
              onTemplateUpdatedFromServer={handleTemplateUpdatedFromServer}
            />
          ) : null}

          {step === 5 ? (
            <Step5ReviewStep
              templateId={templateId}
              status={status}
              title={title}
              familyName={familyName}
              catalogUid={catalogUid}
              familyAttributes={familyAttributes}
              category={category}
              fabricSummary={fabricSummary}
              variants={variants}
              details={details}
              sizeGuide={sizeGuide}
              printZones={printZones}
              studioBases={studioBases}
              referencePhotos={referencePhotos}
              externalFamilyKey={externalFamilyKey}
              adminSpecOverride={adminSpecOverride}
              isAdmin={userRoles.includes('admin')}
              bundles={initialBundles}
              saving={saving}
              onSaveDraft={async () => {
                await persistTemplate('DRAFT', 5);
              }}
              onPublishActive={async () => {
                await persistTemplate('ACTIVE', 5);
              }}
              onTemplateUpdated={handleTemplateUpdatedFromServer}
              onStampOffer={handleStampOffer}
              onStampBundle={handleStampBundle}
            />
          ) : null}

          {/* Bottom Prev / Next Step Bar */}
          <div className="flex items-center justify-between border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={step <= 1}
              onClick={() => void goToStep(step - 1)}
            >
              &larr; Previous Step
            </Button>

            {step < 5 ? (
              <div className="flex items-center gap-3">
                {step === 1 && (!externalFamilyKey || variants.length === 0) ? (
                  <span className="text-[11px] text-muted-foreground">
                    Select a supplier product to continue
                  </span>
                ) : null}
                <Button
                  type="button"
                  size="lg"
                  data-testid="wizard-next-btn"
                  disabled={step === 1 && (!externalFamilyKey || variants.length === 0)}
                  onClick={() => void goToStep(step + 1)}
                >
                  Next: {STEPS[step]?.title} &rarr;
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Sticky Live Preview Sidebar */}
        {showSidebar ? (
          <aside className="lg:col-span-4">
            <div className="sticky top-20 space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Live Template Preview
                </span>
                <div className="flex items-center gap-1.5">
                  {printZones.length > 0 ? (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${liveEligibilityBadge.className}`}
                    >
                      {liveEligibilityBadge.label}
                    </span>
                  ) : null}
                  <Badge variant="secondary">{status}</Badge>
                </div>
              </div>

              <div
                data-canvas="light"
                className="cilqe-mockup-canvas overflow-hidden rounded-lg border border-border"
              >
                {primaryReferencePhoto ? (
                  <img
                    src={`/api/creative/reference-photos/${encodeURIComponent(primaryReferencePhoto.id)}/image`}
                    alt={primaryReferencePhoto.label}
                    className="mx-auto h-48 w-full object-contain p-2"
                  />
                ) : primaryCalibratedBase ? (
                  <img
                    src={`/api/creative/studio-bases/${encodeURIComponent(primaryCalibratedBase.id)}/image?layer=base&v=${primaryCalibratedBase.calibrationVersion ?? 1}`}
                    alt={primaryCalibratedBase.title}
                    className="mx-auto h-48 w-full object-contain p-2"
                  />
                ) : (
                  <ProductFamilyVisual
                    category={category}
                    provider={provider}
                    catalogUid={catalogUid}
                    title={title || familyName || 'Cilqe Product'}
                    activeColorHex={distinctColors[0]?.hex ?? null}
                  />
                )}
              </div>

              <div className="space-y-2 text-xs">
                <h3 className="text-base font-bold text-foreground">
                  {title || familyName || 'Select a supplier blank'}
                </h3>
                {details.fitSummary ? (
                  <p className="text-muted-foreground">{details.fitSummary}</p>
                ) : null}

                {distinctColors.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {distinctColors.slice(0, 10).map((c) => (
                      <span
                        key={c.slug}
                        title={`${c.name} (${c.textilePattern})`}
                        className="size-4 rounded-full border border-border"
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                ) : null}

                <p className="text-muted-foreground">
                  {variants.length} SKUs &bull; {distinctSizes.join(', ') || 'No sizes selected'}
                </p>

                {printZones.length > 0 ? (
                  <div className="space-y-1 border-t border-border pt-2 text-[11px] text-muted-foreground">
                    {printZones.map((pz) => {
                      const photoCount =
                        (pz.referencePhotoIds?.length ?? 0) + pz.studioBlankBaseIds.length;
                      const guideCount = pz.printSpecIds?.length ?? (pz.printSpecId ? 1 : 0);
                      return (
                        <div key={pz.placement} className="flex justify-between gap-2">
                          <span>{placementLabel(pz.placement)}</span>
                          <span className="font-mono">
                            {pz.widthInches}&times;{pz.heightInches}&Prime; ({photoCount} photo
                            {photoCount === 1 ? '' : 's'} &middot; {guideCount} guide
                            {guideCount === 1 ? '' : 's'})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

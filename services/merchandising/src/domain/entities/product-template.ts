import {
  DomainError,
  classifyPrintSpecRiskTier,
  derivePrintSpecProvenance,
  err,
  evaluatePublishingEligibility,
  ok,
  validatePrintZoneVisualCalibration,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  AdminSpecOverrideDto,
  BlankCategory,
  CilqeProductTemplateDto,
  CilqeProductTemplateStatus,
  PrintPlacement,
  PrintZoneVisualCalibrationDto,
  ProductSizeGuideDto,
  ProductTemplateDetailsDto,
  ProductTemplatePrintZoneDto,
  ProviderId,
  PublishingEligibility,
  SampleVerificationRecordDto,
  TemplateVariantSnapshotDto,
  VerifyPrintZoneSampleRequest,
} from '@cilqe/generated-types';
import { normalizeTemplateVariantSnapshots } from './variant-snapshot.js';

export interface CreateProductTemplateInput {
  readonly title: string;
  readonly slug?: string | null;
  readonly status?: CilqeProductTemplateStatus;
  readonly wizardStep?: number;
  readonly category?: BlankCategory;
  readonly provider: ProviderId;
  readonly catalogUid: string;
  readonly externalFamilyKey: string;
  readonly familyName: string;
  readonly brand?: string | null;
  readonly printPlacementLabel?: string | null;
  readonly fabricSummary?: string | null;
  readonly familyAttributes?: Record<string, string>;
  readonly variantAxes?: readonly string[];
  readonly variants?: readonly TemplateVariantSnapshotDto[];
  readonly details?: ProductTemplateDetailsDto;
  readonly sizeGuide?: ProductSizeGuideDto;
  readonly printZones?: readonly ProductTemplatePrintZoneDto[];
  readonly studioBlankBaseIds?: readonly string[];
  readonly referencePhotoIds?: readonly string[];
  readonly printSpecIds?: readonly string[];
  readonly createdBy: string;
}

export interface UpdateProductTemplateInput {
  readonly title?: string;
  readonly slug?: string | null;
  readonly status?: CilqeProductTemplateStatus;
  readonly wizardStep?: number;
  readonly category?: BlankCategory;
  readonly familyName?: string;
  readonly brand?: string | null;
  readonly printPlacementLabel?: string | null;
  readonly fabricSummary?: string | null;
  readonly familyAttributes?: Record<string, string>;
  readonly variantAxes?: readonly string[];
  readonly variants?: readonly TemplateVariantSnapshotDto[];
  readonly details?: ProductTemplateDetailsDto;
  readonly sizeGuide?: ProductSizeGuideDto;
  readonly printZones?: readonly ProductTemplatePrintZoneDto[];
  readonly studioBlankBaseIds?: readonly string[];
  readonly referencePhotoIds?: readonly string[];
  readonly printSpecIds?: readonly string[];
}

export function slugifyTemplateTitle(title: string): string | null {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || null;
}

function normalizeSizeGuide(guide?: ProductSizeGuideDto): ProductSizeGuideDto {
  if (!guide) {
    return {
      unit: 'cm',
      columns: [],
      rows: [],
      diagramDataUrl: null,
      notes: null,
    };
  }
  return {
    unit: guide.unit,
    columns: guide.columns.map((c) => c.trim()).filter(Boolean),
    rows: guide.rows.map((r) => ({
      label: r.label.trim(),
      values: { ...r.values },
    })),
    diagramDataUrl: guide.diagramDataUrl ?? null,
    notes: guide.notes ?? null,
  };
}

function normalizeDetails(details?: ProductTemplateDetailsDto): ProductTemplateDetailsDto {
  if (!details) return {};
  return {
    ...(details.description !== undefined ? { description: details.description } : {}),
    ...(details.bulletHighlights !== undefined
      ? { bulletHighlights: [...details.bulletHighlights] }
      : {}),
    ...(details.fitSummary !== undefined ? { fitSummary: details.fitSummary } : {}),
    ...(details.careInstructions !== undefined
      ? { careInstructions: [...details.careInstructions] }
      : {}),
    ...(details.tags !== undefined ? { tags: [...details.tags] } : {}),
    ...(details.skuPrefix !== undefined ? { skuPrefix: details.skuPrefix } : {}),
  };
}

interface PrintZoneNormalizationContext {
  readonly category: BlankCategory;
  readonly familyName: string;
  readonly catalogUid: string;
  readonly printPlacementLabel: string | null;
  readonly familyAttributes: Readonly<Record<string, string>>;
}

function normalizeVisualCalibration(
  cal: PrintZoneVisualCalibrationDto | null | undefined,
): Result<PrintZoneVisualCalibrationDto | null> {
  if (cal === undefined || cal === null) {
    return ok(null);
  }
  const validation = validatePrintZoneVisualCalibration(cal);
  if (!validation.ok) {
    return err(new DomainError(validation.code, validation.message));
  }
  return ok({
    referencePhotoId: cal.referencePhotoId.trim(),
    region: {
      xNorm: cal.region.xNorm,
      yNorm: cal.region.yNorm,
      widthNorm: cal.region.widthNorm,
      heightNorm: cal.region.heightNorm,
      ...(cal.region.rotationDeg !== undefined ? { rotationDeg: cal.region.rotationDeg } : {}),
      anchorMode: cal.region.anchorMode,
    },
    ...(cal.exclusionZones !== undefined
      ? {
          exclusionZones: cal.exclusionZones.slice(0, 8).map((ez) => ({
            kind: ez.kind,
            ...(ez.label !== undefined
              ? { label: ez.label?.trim() ? ez.label.trim() : null }
              : {}),
            xNorm: ez.xNorm,
            yNorm: ez.yNorm,
            widthNorm: ez.widthNorm,
            heightNorm: ez.heightNorm,
          })) as NonNullable<PrintZoneVisualCalibrationDto['exclusionZones']>,
        }
      : {}),
    updatedAt: cal.updatedAt,
  });
}

const DIMENSION_CHANGE_EPSILON = 1e-6;

function normalizePrintZones(
  zones: readonly ProductTemplatePrintZoneDto[] | undefined,
  context: PrintZoneNormalizationContext,
  previousZonesByPlacement?: ReadonlyMap<PrintPlacement, ProductTemplatePrintZoneDto>,
): Result<ProductTemplatePrintZoneDto[]> {
  if (!zones) return ok([]);
  const deduped = new Map<string, ProductTemplatePrintZoneDto>();
  for (const z of zones) {
    const view = z.view.trim().toLowerCase() || 'front';
    const baseIds = [...new Set(z.studioBlankBaseIds.map((id) => id.trim()).filter(Boolean))];
    const referencePhotoIds = [
      ...new Set((z.referencePhotoIds ?? []).map((id) => id.trim()).filter(Boolean)),
    ];
    const specIdCandidates = [
      ...(z.printSpecIds ?? []),
      ...(z.printSpecId ? [z.printSpecId] : []),
    ]
      .map((id) => id.trim())
      .filter(Boolean);
    const printSpecIds = [...new Set(specIdCandidates)];
    const primarySpecId = printSpecIds[0] ?? null;

    const calResult = normalizeVisualCalibration(z.visualCalibration);
    if (!calResult.ok) return calResult;
    const visualCalibration = calResult.value;

    const prevZone = previousZonesByPlacement?.get(z.placement);
    const dimensionsChanged = prevZone
      ? Math.abs(z.widthInches - prevZone.widthInches) > DIMENSION_CHANGE_EPSILON ||
        Math.abs(z.heightInches - prevZone.heightInches) > DIMENSION_CHANGE_EPSILON
      : false;
    const staleSampleDemoted = Boolean(
      prevZone &&
        prevZone.specProvenance === 'SAMPLE_VERIFIED' &&
        dimensionsChanged &&
        printSpecIds.length === 0,
    );

    let specProvenance: NonNullable<ProductTemplatePrintZoneDto['specProvenance']>;
    let latestSampleVerification: SampleVerificationRecordDto | null;

    if (staleSampleDemoted) {
      specProvenance = 'MANUAL_ESTIMATE';
      latestSampleVerification = null;
    } else if (
      prevZone &&
      prevZone.specProvenance === 'SAMPLE_VERIFIED' &&
      !dimensionsChanged &&
      printSpecIds.length === 0 &&
      (z.specProvenance === undefined || z.specProvenance === 'SAMPLE_VERIFIED')
    ) {
      specProvenance = 'SAMPLE_VERIFIED';
      latestSampleVerification = z.latestSampleVerification
        ? structuredClone(z.latestSampleVerification)
        : prevZone.latestSampleVerification
          ? structuredClone(prevZone.latestSampleVerification)
          : null;
    } else {
      specProvenance = derivePrintSpecProvenance({
        explicitProvenance: z.specProvenance,
        printSpecIds,
        legacyPrintSpecId: primarySpecId,
        hasVisualCalibration: Boolean(visualCalibration),
        matchesDynamicProfile: z.specProvenance === 'DYNAMIC_DIMENSIONS',
        matchesCategoryFallback: z.specProvenance === 'CATEGORY_FALLBACK',
      });
      latestSampleVerification = z.latestSampleVerification
        ? structuredClone(z.latestSampleVerification)
        : null;
    }

    const riskTier = classifyPrintSpecRiskTier({
      category: context.category,
      familyName: context.familyName,
      catalogUid: context.catalogUid,
      printPlacementLabel: context.printPlacementLabel,
      familyAttributes: context.familyAttributes,
      placement: z.placement,
    });

    deduped.set(z.placement, {
      placement: z.placement,
      view,
      widthInches: z.widthInches,
      heightInches: z.heightInches,
      minDpi: Math.max(300, Math.round(z.minDpi)),
      printSpecId: primarySpecId,
      ...(z.printSpecPreviewUrl !== undefined
        ? { printSpecPreviewUrl: z.printSpecPreviewUrl }
        : { printSpecPreviewUrl: null }),
      printSpecIds,
      referencePhotoIds,
      placementNotes: z.placementNotes?.trim() ? z.placementNotes.trim() : null,
      studioBlankBaseIds: baseIds,
      specProvenance,
      riskTier,
      visualCalibration,
      inheritedFromSpecId: z.inheritedFromSpecId?.trim() || null,
      latestSampleVerification,
    });
  }
  return ok([...deduped.values()]);
}

function computeTemplateEligibility(
  printZones: readonly ProductTemplatePrintZoneDto[],
  context: PrintZoneNormalizationContext,
  adminSpecOverride: AdminSpecOverrideDto | null | undefined,
): {
  readonly publishingEligibility: PublishingEligibility;
  readonly unverifiedPrintSpecWarnings: string[];
} {
  const fallbackRiskTier = classifyPrintSpecRiskTier({
    category: context.category,
    familyName: context.familyName,
    catalogUid: context.catalogUid,
    printPlacementLabel: context.printPlacementLabel,
    familyAttributes: context.familyAttributes,
  });
  const evalRes = evaluatePublishingEligibility({
    zones: printZones.map((pz) => ({
      placement: pz.placement,
      riskTier: pz.riskTier,
      specProvenance: pz.specProvenance,
    })),
    fallbackRiskTier,
    adminSpecOverride: adminSpecOverride ?? null,
  });
  return {
    publishingEligibility: evalRes.publishingEligibility,
    unverifiedPrintSpecWarnings: [...evalRes.unverifiedPrintSpecWarnings],
  };
}

function collectStudioBlankBaseIds(
  printZones: readonly ProductTemplatePrintZoneDto[],
  explicitIds?: readonly string[],
): string[] {
  const all = new Set<string>();
  for (const id of explicitIds ?? []) {
    const trimmed = id.trim();
    if (trimmed) all.add(trimmed);
  }
  for (const pz of printZones) {
    for (const id of pz.studioBlankBaseIds) {
      const trimmed = id.trim();
      if (trimmed) all.add(trimmed);
    }
  }
  return [...all];
}

function collectReferencePhotoIds(
  printZones: readonly ProductTemplatePrintZoneDto[],
  explicitIds?: readonly string[],
): string[] {
  const all = new Set<string>();
  for (const id of explicitIds ?? []) {
    const trimmed = id.trim();
    if (trimmed) all.add(trimmed);
  }
  for (const pz of printZones) {
    for (const id of pz.referencePhotoIds ?? []) {
      const trimmed = id.trim();
      if (trimmed) all.add(trimmed);
    }
  }
  return [...all];
}

function collectPrintSpecIds(
  printZones: readonly ProductTemplatePrintZoneDto[],
  explicitIds?: readonly string[],
): string[] {
  const all = new Set<string>();
  for (const id of explicitIds ?? []) {
    const trimmed = id.trim();
    if (trimmed) all.add(trimmed);
  }
  for (const pz of printZones) {
    for (const id of pz.printSpecIds ?? []) {
      const trimmed = id.trim();
      if (trimmed) all.add(trimmed);
    }
    if (pz.printSpecId?.trim()) {
      all.add(pz.printSpecId.trim());
    }
  }
  return [...all];
}

function validateActiveCompleteness(dto: CilqeProductTemplateDto): Result<void> {
  const issues: string[] = [];
  if (dto.title.trim().length < 2) {
    issues.push('title must be at least 2 characters');
  }
  if (dto.variants.length === 0) {
    issues.push('at least 1 selected supplier variant is required');
  }
  if (dto.printZones.length === 0) {
    issues.push('at least 1 print zone (>= 300 DPI) is required');
  } else {
    for (const pz of dto.printZones) {
      if (!(pz.widthInches > 0 && pz.heightInches > 0 && pz.minDpi >= 300)) {
        issues.push(`print zone ${pz.placement} must declare positive dimensions at >= 300 DPI`);
      }
      const hasPhotoOrBlank =
        (pz.referencePhotoIds?.length ?? 0) > 0 || pz.studioBlankBaseIds.length > 0;
      if (!hasPhotoOrBlank) {
        issues.push(
          `placement "${pz.placement}" requires at least 1 product reference photo or calibrated blank`,
        );
      }
    }
  }
  if (issues.length > 0) {
    return err(
      new DomainError(
        'TEMPLATE_INCOMPLETE',
        `Cannot publish template as ACTIVE: ${issues.join('; ')}.`,
      ),
    );
  }
  return ok(undefined);
}

export class CilqeProductTemplate {
  private constructor(private props: CilqeProductTemplateDto) {}

  public get id(): string {
    return this.props.id;
  }

  public get status(): CilqeProductTemplateStatus {
    return this.props.status;
  }

  public static create(input: CreateProductTemplateInput): Result<CilqeProductTemplate> {
    const title = input.title.trim();
    if (!title || title.length > 200) {
      return err(
        new DomainError('INVALID_TITLE', 'Template title must be between 1 and 200 characters.'),
      );
    }

    const status: CilqeProductTemplateStatus = input.status ?? 'DRAFT';
    const wizardStep = Math.min(5, Math.max(1, Math.round(input.wizardStep ?? 1)));
    const category = input.category ?? 'uncategorized';
    const catalogUid = input.catalogUid.trim();
    const familyName = input.familyName.trim() || title;
    const printPlacementLabel = input.printPlacementLabel ?? null;
    const familyAttributes = { ...(input.familyAttributes ?? {}) };
    const context: PrintZoneNormalizationContext = {
      category,
      familyName,
      catalogUid,
      printPlacementLabel,
      familyAttributes,
    };
    const printZonesResult = normalizePrintZones(input.printZones, context);
    if (!printZonesResult.ok) return printZonesResult;
    const printZones = printZonesResult.value;
    const studioBlankBaseIds = collectStudioBlankBaseIds(printZones, input.studioBlankBaseIds);
    const referencePhotoIds = collectReferencePhotoIds(printZones, input.referencePhotoIds);
    const printSpecIds = collectPrintSpecIds(printZones, input.printSpecIds);
    const eligibility = computeTemplateEligibility(printZones, context, null);
    const now = new Date().toISOString();

    const dto: CilqeProductTemplateDto = {
      id: globalThis.crypto.randomUUID(),
      title,
      slug: input.slug !== undefined ? input.slug : slugifyTemplateTitle(title),
      status,
      wizardStep,
      category,
      provider: input.provider,
      catalogUid,
      externalFamilyKey: input.externalFamilyKey.trim(),
      familyName,
      brand: input.brand ?? null,
      printPlacementLabel,
      fabricSummary: input.fabricSummary ?? null,
      familyAttributes,
      variantAxes: [...(input.variantAxes ?? [])],
      variants: normalizeTemplateVariantSnapshots(input.variants ?? []),
      details: normalizeDetails(input.details),
      sizeGuide: normalizeSizeGuide(input.sizeGuide),
      printZones,
      studioBlankBaseIds,
      referencePhotoIds,
      printSpecIds,
      publishingEligibility: eligibility.publishingEligibility,
      unverifiedPrintSpecWarnings: eligibility.unverifiedPrintSpecWarnings,
      adminSpecOverride: null,
      createdBy: input.createdBy.trim() || 'unknown',
      createdAt: now,
      updatedAt: now,
    };

    if (status === 'ACTIVE') {
      const valid = validateActiveCompleteness(dto);
      if (!valid.ok) return valid;
    }

    return ok(new CilqeProductTemplate(dto));
  }

  public static rehydrate(dto: CilqeProductTemplateDto): Result<CilqeProductTemplate> {
    const context: PrintZoneNormalizationContext = {
      category: dto.category,
      familyName: dto.familyName,
      catalogUid: dto.catalogUid,
      printPlacementLabel: dto.printPlacementLabel ?? null,
      familyAttributes: dto.familyAttributes,
    };
    const printZonesResult = normalizePrintZones(dto.printZones, context);
    if (!printZonesResult.ok) return printZonesResult;
    const printZones = printZonesResult.value;
    const adminSpecOverride = dto.adminSpecOverride ? structuredClone(dto.adminSpecOverride) : null;
    const eligibility = computeTemplateEligibility(printZones, context, adminSpecOverride);
    return ok(
      new CilqeProductTemplate({
        ...dto,
        slug: dto.slug ?? null,
        status: dto.status ?? 'DRAFT',
        wizardStep: Math.min(5, Math.max(1, Math.round(dto.wizardStep ?? 1))),
        brand: dto.brand ?? null,
        printPlacementLabel: dto.printPlacementLabel ?? null,
        fabricSummary: dto.fabricSummary ?? null,
        familyAttributes: { ...dto.familyAttributes },
        variantAxes: [...dto.variantAxes],
        variants: normalizeTemplateVariantSnapshots(dto.variants),
        details: normalizeDetails(dto.details),
        sizeGuide: normalizeSizeGuide(dto.sizeGuide),
        printZones,
        studioBlankBaseIds: collectStudioBlankBaseIds(printZones, dto.studioBlankBaseIds),
        referencePhotoIds: collectReferencePhotoIds(printZones, dto.referencePhotoIds),
        printSpecIds: collectPrintSpecIds(printZones, dto.printSpecIds),
        publishingEligibility: eligibility.publishingEligibility,
        unverifiedPrintSpecWarnings: eligibility.unverifiedPrintSpecWarnings,
        adminSpecOverride,
      }),
    );
  }

  public update(input: UpdateProductTemplateInput): Result<{ publishedTransition: boolean }> {
    const previousStatus = this.props.status;
    let nextTitle = this.props.title;
    if (input.title !== undefined) {
      const trimmed = input.title.trim();
      if (!trimmed || trimmed.length > 200) {
        return err(
          new DomainError('INVALID_TITLE', 'Template title must be between 1 and 200 characters.'),
        );
      }
      nextTitle = trimmed;
    }

    const nextCategory = input.category ?? this.props.category;
    const nextFamilyName =
      input.familyName !== undefined ? input.familyName.trim() : this.props.familyName;
    const nextPrintPlacementLabel =
      input.printPlacementLabel !== undefined
        ? input.printPlacementLabel
        : this.props.printPlacementLabel;
    const nextFamilyAttributes =
      input.familyAttributes !== undefined
        ? { ...input.familyAttributes }
        : this.props.familyAttributes;

    const previousZonesByPlacement =
      input.printZones !== undefined
        ? new Map(this.props.printZones.map((pz) => [pz.placement, pz]))
        : undefined;
    const nextContext: PrintZoneNormalizationContext = {
      category: nextCategory,
      familyName: nextFamilyName,
      catalogUid: this.props.catalogUid,
      printPlacementLabel: nextPrintPlacementLabel,
      familyAttributes: nextFamilyAttributes,
    };

    const nextPrintZonesResult = normalizePrintZones(
      input.printZones !== undefined ? input.printZones : this.props.printZones,
      nextContext,
      previousZonesByPlacement,
    );
    if (!nextPrintZonesResult.ok) return nextPrintZonesResult;
    const nextPrintZones = nextPrintZonesResult.value;
    const nextBlankIds = collectStudioBlankBaseIds(
      nextPrintZones,
      input.studioBlankBaseIds ?? this.props.studioBlankBaseIds,
    );
    const nextReferencePhotoIds = collectReferencePhotoIds(
      nextPrintZones,
      input.referencePhotoIds ??
        (input.printZones !== undefined ? undefined : this.props.referencePhotoIds),
    );
    const nextPrintSpecIds = collectPrintSpecIds(
      nextPrintZones,
      input.printSpecIds ??
        (input.printZones !== undefined ? undefined : this.props.printSpecIds),
    );
    const nextStatus = input.status ?? this.props.status;
    const nextEligibility = computeTemplateEligibility(
      nextPrintZones,
      nextContext,
      this.props.adminSpecOverride ?? null,
    );

    const candidate: CilqeProductTemplateDto = {
      ...this.props,
      title: nextTitle,
      slug: input.slug !== undefined ? input.slug : this.props.slug ?? slugifyTemplateTitle(nextTitle),
      status: nextStatus,
      wizardStep:
        input.wizardStep !== undefined
          ? Math.min(5, Math.max(1, Math.round(input.wizardStep)))
          : this.props.wizardStep,
      category: nextCategory,
      familyName: nextFamilyName,
      brand: input.brand !== undefined ? input.brand : this.props.brand,
      printPlacementLabel: nextPrintPlacementLabel,
      fabricSummary:
        input.fabricSummary !== undefined ? input.fabricSummary : this.props.fabricSummary,
      familyAttributes: nextFamilyAttributes,
      variantAxes:
        input.variantAxes !== undefined ? [...input.variantAxes] : this.props.variantAxes,
      variants:
        input.variants !== undefined
          ? normalizeTemplateVariantSnapshots(input.variants)
          : this.props.variants,
      details: input.details !== undefined ? normalizeDetails(input.details) : this.props.details,
      sizeGuide:
        input.sizeGuide !== undefined ? normalizeSizeGuide(input.sizeGuide) : this.props.sizeGuide,
      printZones: nextPrintZones,
      studioBlankBaseIds: nextBlankIds,
      referencePhotoIds: nextReferencePhotoIds,
      printSpecIds: nextPrintSpecIds,
      publishingEligibility: nextEligibility.publishingEligibility,
      unverifiedPrintSpecWarnings: nextEligibility.unverifiedPrintSpecWarnings,
      updatedAt: new Date().toISOString(),
    };

    if (nextStatus === 'ACTIVE') {
      const valid = validateActiveCompleteness(candidate);
      if (!valid.ok) return valid;
    }

    this.props = candidate;
    return ok({
      publishedTransition: previousStatus !== 'ACTIVE' && nextStatus === 'ACTIVE',
    });
  }

  public recordSampleVerification(
    placement: PrintPlacement,
    input: VerifyPrintZoneSampleRequest,
    verifiedBy: string,
  ): Result<SampleVerificationRecordDto> {
    const zoneIndex = this.props.printZones.findIndex((pz) => pz.placement === placement);
    if (zoneIndex === -1) {
      return err(
        new DomainError(
          'PRINT_ZONE_NOT_FOUND',
          `Print zone "${placement}" was not found on template ${this.props.id}.`,
        ),
      );
    }

    const hasDimensions =
      Number.isFinite(input.measuredWidthInches) &&
      input.measuredWidthInches > 0 &&
      Number.isFinite(input.measuredHeightInches) &&
      input.measuredHeightInches > 0;
    const notes = input.notes?.trim() || null;
    const sampleOrderRef = input.sampleOrderRef?.trim() || null;
    if (!hasDimensions || (!notes && !sampleOrderRef)) {
      return err(
        new DomainError(
          'INVALID_SAMPLE_VERIFICATION',
          'Sample verification requires positive measured dimensions and non-empty notes or sampleOrderRef.',
        ),
      );
    }

    const now = new Date().toISOString();
    const record: SampleVerificationRecordDto = {
      id: globalThis.crypto.randomUUID(),
      productTemplateId: this.props.id,
      placement,
      sampleOrderRef,
      measuredWidthInches: input.measuredWidthInches,
      measuredHeightInches: input.measuredHeightInches,
      topOffsetInches: input.topOffsetInches ?? null,
      horizontalDriftMm: input.horizontalDriftMm ?? null,
      bleedObservedMm: input.bleedObservedMm ?? null,
      samplePhotoReferenceId: input.samplePhotoReferenceId?.trim() || null,
      notes,
      verifiedBy: verifiedBy.trim() || 'unknown',
      verifiedAt: now,
    };

    const target = this.props.printZones[zoneIndex]!;
    const context: PrintZoneNormalizationContext = {
      category: this.props.category,
      familyName: this.props.familyName,
      catalogUid: this.props.catalogUid,
      printPlacementLabel: this.props.printPlacementLabel ?? null,
      familyAttributes: this.props.familyAttributes,
    };
    const riskTier =
      target.riskTier ??
      classifyPrintSpecRiskTier({
        category: context.category,
        familyName: context.familyName,
        catalogUid: context.catalogUid,
        printPlacementLabel: context.printPlacementLabel,
        familyAttributes: context.familyAttributes,
        placement: target.placement,
      });

    const nextZones = [...this.props.printZones];
    nextZones[zoneIndex] = {
      ...target,
      widthInches: input.measuredWidthInches,
      heightInches: input.measuredHeightInches,
      specProvenance: 'SAMPLE_VERIFIED',
      riskTier,
      latestSampleVerification: record,
    };

    const eligibility = computeTemplateEligibility(
      nextZones,
      context,
      this.props.adminSpecOverride ?? null,
    );

    this.props = {
      ...this.props,
      printZones: nextZones,
      publishingEligibility: eligibility.publishingEligibility,
      unverifiedPrintSpecWarnings: eligibility.unverifiedPrintSpecWarnings,
      updatedAt: now,
    };
    return ok(structuredClone(record));
  }

  public recordAdminSpecOverride(reason: string, approvedBy: string): Result<void> {
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      return err(
        new DomainError('INVALID_OVERRIDE_REASON', 'Admin spec override requires a non-empty reason.'),
      );
    }

    const context: PrintZoneNormalizationContext = {
      category: this.props.category,
      familyName: this.props.familyName,
      catalogUid: this.props.catalogUid,
      printPlacementLabel: this.props.printPlacementLabel ?? null,
      familyAttributes: this.props.familyAttributes,
    };
    const fallbackRiskTier = classifyPrintSpecRiskTier({
      category: context.category,
      familyName: context.familyName,
      catalogUid: context.catalogUid,
      printPlacementLabel: context.printPlacementLabel,
      familyAttributes: context.familyAttributes,
    });

    const hasStructural =
      fallbackRiskTier === 'TIER_3_STRUCTURAL' ||
      this.props.printZones.some((pz) => pz.riskTier === 'TIER_3_STRUCTURAL');
    if (hasStructural) {
      return err(
        new DomainError(
          'STRUCTURAL_OVERRIDE_FORBIDDEN',
          'Admin overrides cannot bypass TIER_3_STRUCTURAL supplier or sample verification.',
        ),
      );
    }

    const hasTier2 =
      fallbackRiskTier === 'TIER_2_GEOMETRY' ||
      this.props.printZones.some((pz) => pz.riskTier === 'TIER_2_GEOMETRY');
    if (!hasTier2) {
      return err(
        new DomainError(
          'OVERRIDE_NOT_APPLICABLE',
          'Admin spec override applies only to TIER_2_GEOMETRY blanks.',
        ),
      );
    }

    const now = new Date().toISOString();
    const override: AdminSpecOverrideDto = {
      reason: trimmedReason,
      approvedBy: approvedBy.trim() || 'unknown',
      approvedAt: now,
      riskTier: 'TIER_2_GEOMETRY',
    };
    const eligibility = computeTemplateEligibility(this.props.printZones, context, override);

    this.props = {
      ...this.props,
      adminSpecOverride: override,
      publishingEligibility: eligibility.publishingEligibility,
      unverifiedPrintSpecWarnings: eligibility.unverifiedPrintSpecWarnings,
      updatedAt: now,
    };
    return ok(undefined);
  }

  public toDto(): CilqeProductTemplateDto {
    return {
      ...this.props,
      familyAttributes: { ...this.props.familyAttributes },
      variantAxes: [...this.props.variantAxes],
      variants: normalizeTemplateVariantSnapshots(this.props.variants),
      details: normalizeDetails(this.props.details),
      sizeGuide: normalizeSizeGuide(this.props.sizeGuide),
      printZones: this.props.printZones.map((pz) => ({
        ...pz,
        printSpecIds: [...(pz.printSpecIds ?? [])],
        referencePhotoIds: [...(pz.referencePhotoIds ?? [])],
        studioBlankBaseIds: [...pz.studioBlankBaseIds],
        ...(pz.visualCalibration !== undefined
          ? {
              visualCalibration: pz.visualCalibration
                ? structuredClone(pz.visualCalibration)
                : null,
            }
          : {}),
        ...(pz.latestSampleVerification !== undefined
          ? {
              latestSampleVerification: pz.latestSampleVerification
                ? structuredClone(pz.latestSampleVerification)
                : null,
            }
          : {}),
      })),
      studioBlankBaseIds: [...this.props.studioBlankBaseIds],
      referencePhotoIds: [...(this.props.referencePhotoIds ?? [])],
      printSpecIds: [...(this.props.printSpecIds ?? [])],
      publishingEligibility: this.props.publishingEligibility ?? 'LIVE_READY',
      unverifiedPrintSpecWarnings: [...(this.props.unverifiedPrintSpecWarnings ?? [])],
      adminSpecOverride: this.props.adminSpecOverride
        ? structuredClone(this.props.adminSpecOverride)
        : null,
    };
  }
}

import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  CilqeProductTemplateDto,
  CilqeProductTemplateStatus,
  ProductSizeGuideDto,
  ProductTemplateDetailsDto,
  ProductTemplatePrintZoneDto,
  ProviderId,
  TemplateVariantSnapshotDto,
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

function normalizePrintZones(
  zones?: readonly ProductTemplatePrintZoneDto[],
): ProductTemplatePrintZoneDto[] {
  if (!zones) return [];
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
    });
  }
  return [...deduped.values()];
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
    const printZones = normalizePrintZones(input.printZones);
    const studioBlankBaseIds = collectStudioBlankBaseIds(printZones, input.studioBlankBaseIds);
    const referencePhotoIds = collectReferencePhotoIds(printZones, input.referencePhotoIds);
    const printSpecIds = collectPrintSpecIds(printZones, input.printSpecIds);
    const now = new Date().toISOString();

    const dto: CilqeProductTemplateDto = {
      id: globalThis.crypto.randomUUID(),
      title,
      slug: input.slug !== undefined ? input.slug : slugifyTemplateTitle(title),
      status,
      wizardStep,
      category: input.category ?? 'uncategorized',
      provider: input.provider,
      catalogUid: input.catalogUid.trim(),
      externalFamilyKey: input.externalFamilyKey.trim(),
      familyName: input.familyName.trim() || title,
      brand: input.brand ?? null,
      printPlacementLabel: input.printPlacementLabel ?? null,
      fabricSummary: input.fabricSummary ?? null,
      familyAttributes: { ...(input.familyAttributes ?? {}) },
      variantAxes: [...(input.variantAxes ?? [])],
      variants: normalizeTemplateVariantSnapshots(input.variants ?? []),
      details: normalizeDetails(input.details),
      sizeGuide: normalizeSizeGuide(input.sizeGuide),
      printZones,
      studioBlankBaseIds,
      referencePhotoIds,
      printSpecIds,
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
    const printZones = normalizePrintZones(dto.printZones);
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

    const nextPrintZones =
      input.printZones !== undefined
        ? normalizePrintZones(input.printZones)
        : this.props.printZones;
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

    const candidate: CilqeProductTemplateDto = {
      ...this.props,
      title: nextTitle,
      slug: input.slug !== undefined ? input.slug : this.props.slug ?? slugifyTemplateTitle(nextTitle),
      status: nextStatus,
      wizardStep:
        input.wizardStep !== undefined
          ? Math.min(5, Math.max(1, Math.round(input.wizardStep)))
          : this.props.wizardStep,
      category: input.category ?? this.props.category,
      familyName: input.familyName !== undefined ? input.familyName.trim() : this.props.familyName,
      brand: input.brand !== undefined ? input.brand : this.props.brand,
      printPlacementLabel:
        input.printPlacementLabel !== undefined
          ? input.printPlacementLabel
          : this.props.printPlacementLabel,
      fabricSummary:
        input.fabricSummary !== undefined ? input.fabricSummary : this.props.fabricSummary,
      familyAttributes:
        input.familyAttributes !== undefined
          ? { ...input.familyAttributes }
          : this.props.familyAttributes,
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
      })),
      studioBlankBaseIds: [...this.props.studioBlankBaseIds],
      referencePhotoIds: [...(this.props.referencePhotoIds ?? [])],
      printSpecIds: [...(this.props.printSpecIds ?? [])],
    };
  }
}

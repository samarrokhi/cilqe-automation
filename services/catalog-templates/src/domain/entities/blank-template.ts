import {
  DomainError,
  Entity,
  Money,
  PrintCoordinates,
  buildProviderIdempotencyKey,
  computeCanonicalSha256,
  err,
  ok,
  type PrintCoordinatesProps,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  BlankTemplateDto,
  BlankTemplateRevisionDto,
  BlankTemplateStatus,
  MarketPriceDto,
  PlacementOverridePatch,
  PreviewAssetDto,
  ProviderId,
  RevisionChangeSource,
  TemplateDiffSummaryDto,
  TemplateVariantDto,
  TemplateVariantStatus,
} from '@cilqe/generated-types';
import type {
  BlankTemplateIngestedEvent,
  BlankTemplateRevisionRecordedEvent,
} from '../events/blank-template-events.js';

export type {
  BlankCategory,
  BlankTemplateStatus,
  MarketPriceDto as MarketPrice,
  PlacementOverridePatch,
  PreviewAssetDto as PreviewAsset,
  ProviderId,
  RevisionChangeSource,
  TemplateDiffSummaryDto as TemplateDiffSummary,
  TemplateVariantStatus,
};

export interface TemplateVariant {
  readonly id: string;
  readonly externalVariantId: string;
  readonly externalProductUid: string;
  readonly status: TemplateVariantStatus;
  readonly title: string;
  readonly options: Record<string, string>;
  readonly prices: readonly MarketPriceDto[];
  readonly printAreas: readonly PrintCoordinates[];
}

export type BlankTemplateRevision = BlankTemplateRevisionDto;

export interface IngestVariantInput {
  readonly externalVariantId: string;
  readonly externalProductUid: string;
  readonly title: string;
  readonly options: Record<string, string>;
  readonly prices: readonly MarketPriceDto[];
  readonly printAreas: readonly PrintCoordinatesProps[];
}

export interface IngestTemplateCommand {
  readonly id?: string;
  readonly provider: ProviderId;
  readonly externalTemplateId: string;
  readonly name: string;
  readonly category: BlankCategory;
  readonly previewAsset: PreviewAssetDto | null;
  readonly variants: readonly IngestVariantInput[];
  readonly overwritePlacementOverrides?: boolean;
  readonly runId?: string | null;
  readonly actorId?: string | null;
  readonly syncedAt?: string;
}

export interface OperatorUpdateCommand {
  readonly name?: string;
  readonly category?: BlankCategory;
  readonly status?: BlankTemplateStatus;
  readonly placementOverrides?: readonly PlacementOverridePatch[];
  readonly actorId: string;
}

export interface BlankTemplateProps {
  readonly id: string;
  readonly provider: ProviderId;
  readonly externalTemplateId: string;
  readonly version: number;
  readonly contentHash: string;
  readonly name: string;
  readonly category: BlankCategory;
  readonly status: BlankTemplateStatus;
  readonly previewAsset: PreviewAssetDto | null;
  readonly variants: readonly TemplateVariant[];
  readonly lastSyncedAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RehydrateBlankTemplateProps {
  readonly id: string;
  readonly provider: ProviderId;
  readonly externalTemplateId: string;
  readonly version: number;
  readonly contentHash: string;
  readonly name: string;
  readonly category: BlankCategory;
  readonly status: BlankTemplateStatus;
  readonly previewAsset: PreviewAssetDto | null;
  readonly variants: readonly TemplateVariantDto[];
  readonly lastSyncedAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ReingestOutcome {
  readonly outcome: 'UPDATED' | 'UNCHANGED';
  readonly template: BlankTemplate;
  readonly revision: BlankTemplateRevision | null;
  readonly breakingPrintChange: boolean;
}

const VALID_CATEGORIES = new Set<BlankCategory>([
  'mug',
  't-shirt',
  'hoodie',
  'poster',
  'tote',
  'phone-case',
  'pillow',
  'uncategorized',
]);

const VALID_PROVIDERS = new Set<ProviderId>(['gelato']);
const VALID_STATUSES = new Set<BlankTemplateStatus>([
  'DRAFT',
  'ACTIVE',
  'NEEDS_REVIEW',
  'ARCHIVED',
]);

function validateCountryCode(country: string): boolean {
  return /^[A-Z]{2}$/.test(country.trim().toUpperCase());
}

function compileVariants(
  rawVariants: readonly IngestVariantInput[],
  preserveIdsByExternalId?: Map<string, string>,
): Result<TemplateVariant[]> {
  if (rawVariants.length === 0) {
    return err(
      new DomainError('MISSING_VARIANTS', 'BlankTemplate must define at least one variant.'),
    );
  }

  const compiled: TemplateVariant[] = [];
  const seenExternalIds = new Set<string>();

  for (const raw of rawVariants) {
    const extVarId = raw.externalVariantId.trim();
    const extProdUid = raw.externalProductUid.trim();
    const title = raw.title.trim();
    if (!extVarId || !extProdUid || !title) {
      return err(
        new DomainError(
          'INVALID_VARIANT',
          'Variant externalVariantId, externalProductUid, and title must be non-empty.',
        ),
      );
    }
    if (seenExternalIds.has(extVarId)) {
      return err(
        new DomainError('DUPLICATE_VARIANT', `Duplicate externalVariantId: ${extVarId}`),
      );
    }
    seenExternalIds.add(extVarId);

    if (raw.prices.length === 0) {
      return err(
        new DomainError(
          'MISSING_MARKET_PRICE',
          `Variant ${extVarId} must include at least one market price.`,
        ),
      );
    }

    const normalizedPrices: MarketPriceDto[] = [];
    for (const p of raw.prices) {
      const country = p.country.trim().toUpperCase();
      if (!validateCountryCode(country)) {
        return err(
          new DomainError('INVALID_COUNTRY_CODE', `Invalid ISO-3166 country code: ${p.country}`),
        );
      }
      const money = Money.create(p.unitCostCents, p.currency);
      if (!money.ok) return err(money.error);
      normalizedPrices.push({
        country,
        currency: money.value.currency,
        unitCostCents: money.value.cents,
      });
    }

    if (raw.printAreas.length === 0) {
      return err(
        new DomainError(
          'MISSING_PRINT_AREAS',
          `Variant ${extVarId} must define at least one print area.`,
        ),
      );
    }

    const compiledAreas: PrintCoordinates[] = [];
    for (const area of raw.printAreas) {
      const areaRes = PrintCoordinates.create(area);
      if (!areaRes.ok) return err(areaRes.error);
      compiledAreas.push(areaRes.value);
    }

    compiled.push({
      id: preserveIdsByExternalId?.get(extVarId) ?? globalThis.crypto.randomUUID(),
      externalVariantId: extVarId,
      externalProductUid: extProdUid,
      status: 'ACTIVE',
      title,
      options: { ...raw.options },
      prices: normalizedPrices,
      printAreas: compiledAreas,
    });
  }

  return ok(compiled);
}

function computeContentHash(params: {
  provider: ProviderId;
  externalTemplateId: string;
  name: string;
  category: BlankCategory;
  status: BlankTemplateStatus;
  previewAsset: PreviewAssetDto | null;
  variants: readonly TemplateVariant[];
}): string {
  const canonicalPayload = {
    provider: params.provider,
    externalTemplateId: params.externalTemplateId,
    name: params.name,
    category: params.category,
    status: params.status,
    previewAsset: params.previewAsset,
    variants: [...params.variants]
      .sort((a, b) => a.externalVariantId.localeCompare(b.externalVariantId))
      .map((v) => ({
        externalVariantId: v.externalVariantId,
        externalProductUid: v.externalProductUid,
        status: v.status,
        title: v.title,
        options: v.options,
        prices: [...v.prices].sort((a, b) =>
          `${a.country}:${a.currency}`.localeCompare(`${b.country}:${b.currency}`),
        ),
        printAreas: [...v.printAreas]
          .map((p) => ({ ...p.value }))
          .sort((a, b) => a.placeholderName.localeCompare(b.placeholderName)),
      })),
  };

  return computeCanonicalSha256(canonicalPayload);
}

function mergeMarketPrices(
  existing: readonly MarketPriceDto[],
  incoming: readonly MarketPriceDto[],
  externalVariantId: string,
  priceChanges: TemplateDiffSummaryDto['priceChanges'],
): MarketPriceDto[] {
  const byMarket = new Map<string, MarketPriceDto>();
  for (const price of existing) {
    byMarket.set(`${price.country}:${price.currency}`, price);
  }
  for (const next of incoming) {
    const key = `${next.country}:${next.currency}`;
    const prev = byMarket.get(key);
    if (!prev || prev.unitCostCents !== next.unitCostCents) {
      priceChanges.push({
        externalVariantId,
        country: next.country,
        currency: next.currency,
        previousUnitCostCents: prev ? prev.unitCostCents : null,
        nextUnitCostCents: next.unitCostCents,
      });
    }
    byMarket.set(key, next);
  }
  return [...byMarket.values()].sort((a, b) =>
    `${a.country}:${a.currency}`.localeCompare(`${b.country}:${b.currency}`),
  );
}

export class BlankTemplate extends Entity<string> {
  public readonly provider: ProviderId;
  public readonly externalTemplateId: string;
  private _version: number;
  private _contentHash: string;
  private _name: string;
  private _category: BlankCategory;
  private _status: BlankTemplateStatus;
  private _previewAsset: PreviewAssetDto | null;
  private _variants: readonly TemplateVariant[];
  private _lastSyncedAt: string;
  public readonly createdAt: string;
  private _updatedAt: string;

  private constructor(props: BlankTemplateProps) {
    super(props.id);
    this.provider = props.provider;
    this.externalTemplateId = props.externalTemplateId;
    this._version = props.version;
    this._contentHash = props.contentHash;
    this._name = props.name;
    this._category = props.category;
    this._status = props.status;
    this._previewAsset = props.previewAsset;
    this._variants = Object.freeze([...props.variants]);
    this._lastSyncedAt = props.lastSyncedAt;
    this.createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
  }

  public get version(): number {
    return this._version;
  }
  public get contentHash(): string {
    return this._contentHash;
  }
  public get name(): string {
    return this._name;
  }
  public get category(): BlankCategory {
    return this._category;
  }
  public get status(): BlankTemplateStatus {
    return this._status;
  }
  public get previewAsset(): PreviewAssetDto | null {
    return this._previewAsset;
  }
  public get variants(): readonly TemplateVariant[] {
    return this._variants;
  }
  public get lastSyncedAt(): string {
    return this._lastSyncedAt;
  }
  public get updatedAt(): string {
    return this._updatedAt;
  }

  public static ingestNew(
    cmd: IngestTemplateCommand,
  ): Result<{ template: BlankTemplate; revision: BlankTemplateRevision }> {
    if (!VALID_PROVIDERS.has(cmd.provider)) {
      return err(
        new DomainError('INVALID_PROVIDER', `Unsupported provider: ${String(cmd.provider)}`),
      );
    }

    const externalTemplateId = cmd.externalTemplateId.trim();
    if (!externalTemplateId) {
      return err(
        new DomainError('INVALID_EXTERNAL_TEMPLATE_ID', 'externalTemplateId cannot be empty.'),
      );
    }

    const trimmedName = cmd.name.trim();
    if (trimmedName.length === 0 || trimmedName.length > 160) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_NAME',
          'BlankTemplate name must be between 1 and 160 characters.',
        ),
      );
    }

    if (!VALID_CATEGORIES.has(cmd.category)) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_CATEGORY',
          `Unsupported blank category: ${String(cmd.category)}`,
        ),
      );
    }

    const variantsRes = compileVariants(cmd.variants);
    if (!variantsRes.ok) return err(variantsRes.error);

    const now = cmd.syncedAt ?? new Date().toISOString();
    const id = cmd.id ?? globalThis.crypto.randomUUID();
    const status: BlankTemplateStatus = 'DRAFT';
    const contentHash = computeContentHash({
      provider: cmd.provider,
      externalTemplateId,
      name: trimmedName,
      category: cmd.category,
      status,
      previewAsset: cmd.previewAsset,
      variants: variantsRes.value,
    });

    const template = new BlankTemplate({
      id,
      provider: cmd.provider,
      externalTemplateId,
      version: 1,
      contentHash,
      name: trimmedName,
      category: cmd.category,
      status,
      previewAsset: cmd.previewAsset,
      variants: variantsRes.value,
      lastSyncedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const diffSummary: TemplateDiffSummaryDto = {
      priceChanges: [],
      variantsAdded: variantsRes.value.map((v) => v.externalVariantId),
      variantsRemoved: [],
      printAreaChanges: [],
      placementOverrideChanges: [],
      statusChange: null,
    };

    const snapshot = template.toDto();
    const revision: BlankTemplateRevision = {
      id: globalThis.crypto.randomUUID(),
      templateId: id,
      version: 1,
      changeSource: 'INGESTION',
      actorId: cmd.actorId ?? null,
      runId: cmd.runId ?? null,
      contentHash,
      breakingPrintChange: false,
      diffSummary,
      snapshot,
      createdAt: now,
    };

    const ingestedEvent: BlankTemplateIngestedEvent = {
      eventId: globalThis.crypto.randomUUID(),
      eventName: 'BlankTemplateIngested',
      occurredAt: now,
      templateId: id,
      provider: cmd.provider,
      externalTemplateId,
      version: 1,
      variantCount: variantsRes.value.length,
      isNew: true,
      idempotencyKey: buildProviderIdempotencyKey({
        provider: cmd.provider,
        operation: 'template',
        entityId: externalTemplateId,
        version: 1,
      }),
    };

    const revisionEvent: BlankTemplateRevisionRecordedEvent = {
      eventId: globalThis.crypto.randomUUID(),
      eventName: 'BlankTemplateRevisionRecorded',
      occurredAt: now,
      templateId: id,
      provider: cmd.provider,
      version: 1,
      changeSource: 'INGESTION',
      breakingPrintChange: false,
      demotedToNeedsReview: false,
      contentHash,
      idempotencyKey: buildProviderIdempotencyKey({
        provider: cmd.provider,
        operation: 'revision',
        entityId: externalTemplateId,
        version: 1,
      }),
    };

    template.recordEvent(ingestedEvent);
    template.recordEvent(revisionEvent);

    return ok({ template, revision });
  }

  public static rehydrate(props: RehydrateBlankTemplateProps): Result<BlankTemplate> {
    if (!VALID_PROVIDERS.has(props.provider)) {
      return err(
        new DomainError('INVALID_PROVIDER', `Unsupported provider: ${String(props.provider)}`),
      );
    }
    if (!VALID_CATEGORIES.has(props.category)) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_CATEGORY',
          `Unsupported blank category: ${String(props.category)}`,
        ),
      );
    }
    if (!VALID_STATUSES.has(props.status)) {
      return err(
        new DomainError('INVALID_STATUS', `Unsupported template status: ${String(props.status)}`),
      );
    }
    if (props.variants.length === 0) {
      return err(new DomainError('MISSING_VARIANTS', 'BlankTemplate must have variants.'));
    }

    const compiledVariants: TemplateVariant[] = [];
    for (const v of props.variants) {
      const areas: PrintCoordinates[] = [];
      for (const area of v.printAreas) {
        const areaRes = PrintCoordinates.create(area);
        if (!areaRes.ok) return err(areaRes.error);
        areas.push(areaRes.value);
      }
      compiledVariants.push({
        id: v.id,
        externalVariantId: v.externalVariantId,
        externalProductUid: v.externalProductUid,
        status: v.status,
        title: v.title,
        options: { ...v.options },
        prices: [...v.prices],
        printAreas: areas,
      });
    }

    return ok(
      new BlankTemplate({
        id: props.id,
        provider: props.provider,
        externalTemplateId: props.externalTemplateId,
        version: props.version,
        contentHash: props.contentHash,
        name: props.name,
        category: props.category,
        status: props.status,
        previewAsset: props.previewAsset,
        variants: compiledVariants,
        lastSyncedAt: props.lastSyncedAt,
        createdAt: props.createdAt,
        updatedAt: props.updatedAt,
      }),
    );
  }

  public reingest(cmd: IngestTemplateCommand): Result<ReingestOutcome> {
    const trimmedName = cmd.name.trim();
    if (trimmedName.length === 0 || trimmedName.length > 160) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_NAME',
          'BlankTemplate name must be between 1 and 160 characters.',
        ),
      );
    }
    if (!VALID_CATEGORIES.has(cmd.category)) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_CATEGORY',
          `Unsupported blank category: ${String(cmd.category)}`,
        ),
      );
    }

    const preserveIds = new Map(this._variants.map((v) => [v.externalVariantId, v.id]));
    const incomingRes = compileVariants(cmd.variants, preserveIds);
    if (!incomingRes.ok) return err(incomingRes.error);

    const existingByExtId = new Map(this._variants.map((v) => [v.externalVariantId, v]));
    const incomingByExtId = new Map(incomingRes.value.map((v) => [v.externalVariantId, v]));

    const priceChanges: TemplateDiffSummaryDto['priceChanges'] = [];
    const variantsAdded: string[] = [];
    const variantsRemoved: string[] = [];
    const printAreaChanges: TemplateDiffSummaryDto['printAreaChanges'] = [];
    let breakingPrintChange = false;

    const mergedVariants: TemplateVariant[] = [];

    for (const incomingVariant of incomingRes.value) {
      const existingVariant = existingByExtId.get(incomingVariant.externalVariantId);
      if (!existingVariant) {
        variantsAdded.push(incomingVariant.externalVariantId);
        mergedVariants.push(incomingVariant);
        continue;
      }

      const mergedPrices = mergeMarketPrices(
        existingVariant.prices,
        incomingVariant.prices,
        incomingVariant.externalVariantId,
        priceChanges,
      );

      const existingAreasByPlaceholder = new Map(
        existingVariant.printAreas.map((a) => [a.value.placeholderName, a]),
      );
      const incomingPlaceholders = new Set(
        incomingVariant.printAreas.map((a) => a.value.placeholderName),
      );

      for (const existingPlaceholder of existingAreasByPlaceholder.keys()) {
        if (!incomingPlaceholders.has(existingPlaceholder)) {
          breakingPrintChange = true;
          printAreaChanges.push({
            externalVariantId: incomingVariant.externalVariantId,
            placeholderName: existingPlaceholder,
            reason: 'PLACEHOLDER_REMOVED_OR_RENAMED',
            breaking: true,
          });
        }
      }

      const mergedAreas: PrintCoordinates[] = [];
      for (const nextArea of incomingVariant.printAreas) {
        const prevArea = existingAreasByPlaceholder.get(nextArea.value.placeholderName);
        if (prevArea) {
          const shrunk =
            nextArea.value.widthInches < prevArea.value.widthInches ||
            nextArea.value.heightInches < prevArea.value.heightInches;
          if (shrunk) {
            breakingPrintChange = true;
            printAreaChanges.push({
              externalVariantId: incomingVariant.externalVariantId,
              placeholderName: nextArea.value.placeholderName,
              reason: 'PRINT_AREA_SHRUNK',
              breaking: true,
            });
          } else if (
            nextArea.value.widthInches !== prevArea.value.widthInches ||
            nextArea.value.heightInches !== prevArea.value.heightInches
          ) {
            printAreaChanges.push({
              externalVariantId: incomingVariant.externalVariantId,
              placeholderName: nextArea.value.placeholderName,
              reason: 'PRINT_AREA_EXPANDED',
              breaking: false,
            });
          }
        }

        const shouldPreserveOverrides = !cmd.overwritePlacementOverrides && prevArea !== undefined;
        const areaResult = PrintCoordinates.create({
          placeholderName: nextArea.value.placeholderName,
          name: nextArea.value.name,
          widthInches: nextArea.value.widthInches,
          heightInches: nextArea.value.heightInches,
          minDpi: nextArea.value.minDpi,
          xOffsetPx: shouldPreserveOverrides ? prevArea.value.xOffsetPx : nextArea.value.xOffsetPx,
          yOffsetPx: shouldPreserveOverrides ? prevArea.value.yOffsetPx : nextArea.value.yOffsetPx,
          bleedMarginPx: shouldPreserveOverrides
            ? prevArea.value.bleedMarginPx
            : nextArea.value.bleedMarginPx,
          safeMarginPx: shouldPreserveOverrides
            ? prevArea.value.safeMarginPx
            : nextArea.value.safeMarginPx,
        });
        if (!areaResult.ok) return err(areaResult.error);
        mergedAreas.push(areaResult.value);
      }

      mergedVariants.push({
        id: existingVariant.id,
        externalVariantId: incomingVariant.externalVariantId,
        externalProductUid: incomingVariant.externalProductUid,
        status: 'ACTIVE',
        title: incomingVariant.title,
        options: incomingVariant.options,
        prices: mergedPrices,
        printAreas: mergedAreas,
      });
    }

    // Soft-deactivate missing variants (never hard-delete)
    for (const existingVariant of this._variants) {
      if (!incomingByExtId.has(existingVariant.externalVariantId)) {
        if (existingVariant.status === 'ACTIVE') {
          breakingPrintChange = true;
          variantsRemoved.push(existingVariant.externalVariantId);
        }
        mergedVariants.push({
          ...existingVariant,
          status: 'DISCONTINUED',
        });
      }
    }

    const nextCategory = this._category !== 'uncategorized' ? this._category : cmd.category;
    const previousStatus = this._status;
    let nextStatus = previousStatus;
    let demotedToNeedsReview = false;
    if (previousStatus === 'ACTIVE' && breakingPrintChange) {
      nextStatus = 'NEEDS_REVIEW';
      demotedToNeedsReview = true;
    }

    const nextPreviewAsset = cmd.previewAsset ?? this._previewAsset;
    const newContentHash = computeContentHash({
      provider: this.provider,
      externalTemplateId: this.externalTemplateId,
      name: trimmedName,
      category: nextCategory,
      status: nextStatus,
      previewAsset: nextPreviewAsset,
      variants: mergedVariants,
    });

    const now = cmd.syncedAt ?? new Date().toISOString();
    this._lastSyncedAt = now;

    if (newContentHash === this._contentHash) {
      return ok({
        outcome: 'UNCHANGED',
        template: this,
        revision: null,
        breakingPrintChange: false,
      });
    }

    this._version += 1;
    this._contentHash = newContentHash;
    this._name = trimmedName;
    this._category = nextCategory;
    this._status = nextStatus;
    this._previewAsset = nextPreviewAsset;
    this._variants = Object.freeze(mergedVariants);
    this._updatedAt = now;

    const diffSummary: TemplateDiffSummaryDto = {
      priceChanges,
      variantsAdded,
      variantsRemoved,
      printAreaChanges,
      placementOverrideChanges: [],
      statusChange:
        previousStatus !== nextStatus ? { from: previousStatus, to: nextStatus } : null,
    };

    const revision: BlankTemplateRevision = {
      id: globalThis.crypto.randomUUID(),
      templateId: this.id,
      version: this._version,
      changeSource: 'INGESTION',
      actorId: cmd.actorId ?? null,
      runId: cmd.runId ?? null,
      contentHash: newContentHash,
      breakingPrintChange,
      diffSummary,
      snapshot: this.toDto(),
      createdAt: now,
    };

    const ingestedEvent: BlankTemplateIngestedEvent = {
      eventId: globalThis.crypto.randomUUID(),
      eventName: 'BlankTemplateIngested',
      occurredAt: now,
      templateId: this.id,
      provider: this.provider,
      externalTemplateId: this.externalTemplateId,
      version: this._version,
      variantCount: this._variants.length,
      isNew: false,
      idempotencyKey: buildProviderIdempotencyKey({
        provider: this.provider,
        operation: 'template',
        entityId: this.externalTemplateId,
        version: this._version,
      }),
    };
    this.recordEvent(ingestedEvent);

    const revisionEvent: BlankTemplateRevisionRecordedEvent = {
      eventId: globalThis.crypto.randomUUID(),
      eventName: 'BlankTemplateRevisionRecorded',
      occurredAt: now,
      templateId: this.id,
      provider: this.provider,
      version: this._version,
      changeSource: 'INGESTION',
      breakingPrintChange,
      demotedToNeedsReview,
      contentHash: newContentHash,
      idempotencyKey: buildProviderIdempotencyKey({
        provider: this.provider,
        operation: 'revision',
        entityId: this.externalTemplateId,
        version: this._version,
      }),
    };
    this.recordEvent(revisionEvent);

    return ok({
      outcome: 'UPDATED',
      template: this,
      revision,
      breakingPrintChange,
    });
  }

  public applyOperatorUpdate(
    cmd: OperatorUpdateCommand,
  ): Result<{ changed: boolean; revision: BlankTemplateRevision | null }> {
    const nextName = cmd.name !== undefined ? cmd.name.trim() : this._name;
    if (nextName.length === 0 || nextName.length > 160) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_NAME',
          'BlankTemplate name must be between 1 and 160 characters.',
        ),
      );
    }

    const nextCategory = cmd.category ?? this._category;
    if (!VALID_CATEGORIES.has(nextCategory)) {
      return err(
        new DomainError(
          'INVALID_TEMPLATE_CATEGORY',
          `Unsupported blank category: ${String(nextCategory)}`,
        ),
      );
    }

    const previousStatus = this._status;
    const nextStatus = cmd.status ?? previousStatus;
    if (!VALID_STATUSES.has(nextStatus)) {
      return err(
        new DomainError('INVALID_STATUS', `Unsupported template status: ${String(nextStatus)}`),
      );
    }

    if (nextStatus === 'ACTIVE' && nextCategory === 'uncategorized') {
      return err(
        new DomainError(
          'UNCATEGORIZED_TEMPLATE_ACTIVATION',
          'Assign a valid category before activating an uncategorized template.',
        ),
      );
    }

    const overrideMap = new Map<string, PlacementOverridePatch>();
    for (const patch of cmd.placementOverrides ?? []) {
      overrideMap.set(`${patch.externalVariantId}::${patch.placeholderName}`, patch);
    }

    const placementOverrideChanges: TemplateDiffSummaryDto['placementOverrideChanges'] = [];
    const nextVariants: TemplateVariant[] = [];

    for (const variant of this._variants) {
      const updatedAreas: PrintCoordinates[] = [];
      for (const area of variant.printAreas) {
        const patch = overrideMap.get(`${variant.externalVariantId}::${area.value.placeholderName}`);
        if (!patch) {
          updatedAreas.push(area);
          continue;
        }
        const nextAreaRes = PrintCoordinates.create({
          placeholderName: area.value.placeholderName,
          name: area.value.name,
          widthInches: area.value.widthInches,
          heightInches: area.value.heightInches,
          minDpi: area.value.minDpi,
          xOffsetPx: patch.xOffsetPx ?? area.value.xOffsetPx,
          yOffsetPx: patch.yOffsetPx ?? area.value.yOffsetPx,
          bleedMarginPx: patch.bleedMarginPx ?? area.value.bleedMarginPx,
          safeMarginPx: patch.safeMarginPx ?? area.value.safeMarginPx,
        });
        if (!nextAreaRes.ok) return err(nextAreaRes.error);

        if (
          nextAreaRes.value.value.xOffsetPx !== area.value.xOffsetPx ||
          nextAreaRes.value.value.yOffsetPx !== area.value.yOffsetPx ||
          nextAreaRes.value.value.bleedMarginPx !== area.value.bleedMarginPx ||
          nextAreaRes.value.value.safeMarginPx !== area.value.safeMarginPx
        ) {
          placementOverrideChanges.push({
            externalVariantId: variant.externalVariantId,
            placeholderName: area.value.placeholderName,
          });
        }
        updatedAreas.push(nextAreaRes.value);
      }

      nextVariants.push({
        ...variant,
        printAreas: updatedAreas,
      });
    }

    const newContentHash = computeContentHash({
      provider: this.provider,
      externalTemplateId: this.externalTemplateId,
      name: nextName,
      category: nextCategory,
      status: nextStatus,
      previewAsset: this._previewAsset,
      variants: nextVariants,
    });

    if (newContentHash === this._contentHash) {
      return ok({ changed: false, revision: null });
    }

    const now = new Date().toISOString();
    this._version += 1;
    this._contentHash = newContentHash;
    this._name = nextName;
    this._category = nextCategory;
    this._status = nextStatus;
    this._variants = Object.freeze(nextVariants);
    this._updatedAt = now;

    const statusChanged = previousStatus !== nextStatus;
    const onlyStatusChanged =
      statusChanged &&
      placementOverrideChanges.length === 0 &&
      cmd.name === undefined &&
      cmd.category === undefined;
    const changeSource: RevisionChangeSource = onlyStatusChanged ? 'STATUS_CHANGE' : 'OPERATOR_EDIT';

    const revision: BlankTemplateRevision = {
      id: globalThis.crypto.randomUUID(),
      templateId: this.id,
      version: this._version,
      changeSource,
      actorId: cmd.actorId,
      runId: null,
      contentHash: newContentHash,
      breakingPrintChange: false,
      diffSummary: {
        priceChanges: [],
        variantsAdded: [],
        variantsRemoved: [],
        printAreaChanges: [],
        placementOverrideChanges,
        statusChange: statusChanged ? { from: previousStatus, to: nextStatus } : null,
      },
      snapshot: this.toDto(),
      createdAt: now,
    };

    const operatorRevisionEvent: BlankTemplateRevisionRecordedEvent = {
      eventId: globalThis.crypto.randomUUID(),
      eventName: 'BlankTemplateRevisionRecorded',
      occurredAt: now,
      templateId: this.id,
      provider: this.provider,
      version: this._version,
      changeSource,
      breakingPrintChange: false,
      demotedToNeedsReview: false,
      contentHash: newContentHash,
      idempotencyKey: buildProviderIdempotencyKey({
        provider: this.provider,
        operation: 'revision',
        entityId: this.externalTemplateId,
        version: this._version,
      }),
    };
    this.recordEvent(operatorRevisionEvent);

    return ok({ changed: true, revision });
  }

  public assertPrintReady(): Result<true> {
    const activeVariants = this._variants.filter((v) => v.status === 'ACTIVE');
    if (activeVariants.length === 0) {
      return err(new DomainError('NOT_PRINT_READY', 'Template has no active variants.'));
    }
    for (const v of activeVariants) {
      if (v.printAreas.length === 0) {
        return err(new DomainError('NOT_PRINT_READY', `Variant ${v.id} has no print areas.`));
      }
    }
    return ok(true);
  }

  public toDto(): BlankTemplateDto {
    const mappedVariants = this._variants.map((v) => ({
      id: v.id,
      externalVariantId: v.externalVariantId,
      externalProductUid: v.externalProductUid,
      status: v.status,
      title: v.title,
      options: { ...v.options },
      prices: v.prices as BlankTemplateDto['variants'][number]['prices'],
      printAreas: v.printAreas.map((a) => ({
        ...a.value,
      })) as BlankTemplateDto['variants'][number]['printAreas'],
    }));

    return {
      id: this.id,
      provider: this.provider,
      externalTemplateId: this.externalTemplateId,
      version: this._version,
      contentHash: this._contentHash,
      name: this._name,
      category: this._category,
      status: this._status,
      previewAsset: this._previewAsset ? { ...this._previewAsset } : null,
      variants: mappedVariants as BlankTemplateDto['variants'],
      lastSyncedAt: this._lastSyncedAt,
      createdAt: this.createdAt,
      updatedAt: this._updatedAt,
    };
  }
}

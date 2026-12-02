import {
  DomainError,
  Entity,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  MarketPriceDto,
  ProviderId,
  RawProductDimensionDto,
  RawProductFamilyBasePriceSummaryDto,
  RawProductFamilyDto,
  RawProductFamilyStatus,
  RawProductVariantDto,
  RawProductVariantSelectionPatch,
  RawProductVariantStatus,
} from '@cilqe/generated-types';

export interface IngestRawVariantInput {
  readonly externalProductUid: string;
  readonly status: RawProductVariantStatus;
  readonly title: string;
  readonly options: Record<string, string>;
  readonly colorHex: string | null;
  readonly weightGrams: number | null;
  readonly dimensions: readonly RawProductDimensionDto[];
  readonly isPrintable: boolean | null;
  readonly isStockable: boolean | null;
  readonly supportedCountries: readonly string[];
  readonly notSupportedCountries: readonly string[];
  readonly isSelectedForOffers?: boolean;
  readonly prices?: readonly MarketPriceDto[];
}

export interface IngestRawProductFamilyCommand {
  readonly id?: string;
  readonly provider: ProviderId;
  readonly externalFamilyKey: string;
  readonly catalogUid: string;
  readonly name: string;
  readonly category: BlankCategory;
  readonly familyAttributes: Record<string, string>;
  readonly variantAxes: readonly string[];
  readonly mergeVariantsOnly?: boolean;
  readonly variants: readonly IngestRawVariantInput[];
  readonly syncedAt?: string;
}

export interface UpdateRawProductFamilyCommand {
  readonly name?: string;
  readonly category?: BlankCategory;
  readonly status?: RawProductFamilyStatus;
  readonly variantSelections?: readonly RawProductVariantSelectionPatch[];
  readonly isAdmin: boolean;
}

export interface RawProductFamilyProps {
  readonly id: string;
  readonly provider: ProviderId;
  readonly externalFamilyKey: string;
  readonly catalogUid: string;
  readonly name: string;
  readonly category: BlankCategory;
  readonly status: RawProductFamilyStatus;
  readonly version: number;
  readonly contentHash: string;
  readonly familyAttributes: Record<string, string>;
  readonly variantAxes: readonly string[];
  readonly variants: readonly RawProductVariantDto[];
  readonly lastSyncedAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RawProductFamilyMergeResult {
  readonly outcome: 'UPDATED' | 'UNCHANGED';
  readonly family: RawProductFamily;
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

const VALID_STATUSES = new Set<RawProductFamilyStatus>([
  'IMPORTED',
  'SHORTLISTED',
  'ARCHIVED',
]);

function normalizePrices(prices: readonly MarketPriceDto[]): MarketPriceDto[] {
  const byMarket = new Map<string, MarketPriceDto>();
  for (const p of prices) {
    const country = p.country.trim().toUpperCase();
    const currency = p.currency.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(country) || !/^[A-Z]{3}$/.test(currency)) continue;
    if (!Number.isInteger(p.unitCostCents) || p.unitCostCents < 0) continue;
    byMarket.set(`${country}:${currency}`, {
      country,
      currency,
      unitCostCents: p.unitCostCents,
    });
  }
  return [...byMarket.values()].sort((a, b) =>
    `${a.country}:${a.currency}`.localeCompare(`${b.country}:${b.currency}`),
  );
}

function mergePrices(
  existing: readonly MarketPriceDto[],
  incoming: readonly MarketPriceDto[],
): MarketPriceDto[] {
  return normalizePrices([...existing, ...incoming]);
}

export function computeBasePriceSummaries(
  variants: readonly RawProductVariantDto[],
): RawProductFamilyBasePriceSummaryDto[] {
  const activeVariants = variants.filter((v) => v.status !== 'DISCONTINUED');
  const totalVariantCount = activeVariants.length;
  const groups = new Map<
    string,
    { country: string; currency: string; min: number; max: number; count: number }
  >();

  for (const variant of activeVariants) {
    for (const price of variant.prices) {
      const key = `${price.country}:${price.currency}`;
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, {
          country: price.country,
          currency: price.currency,
          min: price.unitCostCents,
          max: price.unitCostCents,
          count: 1,
        });
      } else {
        existing.min = Math.min(existing.min, price.unitCostCents);
        existing.max = Math.max(existing.max, price.unitCostCents);
        existing.count += 1;
      }
    }
  }

  return [...groups.values()]
    .map((g) => ({
      country: g.country,
      currency: g.currency,
      minUnitCostCents: g.min,
      maxUnitCostCents: g.max,
      pricedVariantCount: g.count,
      totalVariantCount,
    }))
    .sort((a, b) => `${a.country}:${a.currency}`.localeCompare(`${b.country}:${b.currency}`));
}

function computeFamilyContentHash(input: {
  provider: ProviderId;
  externalFamilyKey: string;
  catalogUid: string;
  name: string;
  category: BlankCategory;
  status: RawProductFamilyStatus;
  familyAttributes: Record<string, string>;
  variantAxes: readonly string[];
  variants: readonly RawProductVariantDto[];
}): string {
  const sortedVariants = [...input.variants]
    .sort((a, b) => a.externalProductUid.localeCompare(b.externalProductUid))
    .map((v) => ({
      externalProductUid: v.externalProductUid,
      status: v.status,
      title: v.title,
      options: v.options,
      colorHex: v.colorHex,
      weightGrams: v.weightGrams,
      dimensions: [...v.dimensions].sort((a, b) => a.key.localeCompare(b.key)),
      isPrintable: v.isPrintable,
      isStockable: v.isStockable,
      supportedCountries: [...v.supportedCountries].sort(),
      notSupportedCountries: [...v.notSupportedCountries].sort(),
      isSelectedForOffers: v.isSelectedForOffers,
      prices: normalizePrices(v.prices),
    }));

  return computeCanonicalSha256({
    provider: input.provider,
    externalFamilyKey: input.externalFamilyKey,
    catalogUid: input.catalogUid,
    name: input.name,
    category: input.category,
    status: input.status,
    familyAttributes: input.familyAttributes,
    variantAxes: [...input.variantAxes],
    variants: sortedVariants,
  });
}

export class RawProductFamily extends Entity<string> {
  private readonly props: RawProductFamilyProps;

  private constructor(props: RawProductFamilyProps) {
    super(props.id);
    this.props = props;
  }

  public get provider(): ProviderId {
    return this.props.provider;
  }

  public get externalFamilyKey(): string {
    return this.props.externalFamilyKey;
  }

  public get catalogUid(): string {
    return this.props.catalogUid;
  }

  public get name(): string {
    return this.props.name;
  }

  public get category(): BlankCategory {
    return this.props.category;
  }

  public get status(): RawProductFamilyStatus {
    return this.props.status;
  }

  public get version(): number {
    return this.props.version;
  }

  public get contentHash(): string {
    return this.props.contentHash;
  }

  public get variants(): readonly RawProductVariantDto[] {
    return this.props.variants;
  }

  public static createFromIngestion(
    cmd: IngestRawProductFamilyCommand,
  ): Result<RawProductFamily> {
    if (!cmd.externalFamilyKey.trim()) {
      return err(new DomainError('INVALID_FAMILY_KEY', 'externalFamilyKey is required.'));
    }
    if (!cmd.name.trim()) {
      return err(new DomainError('INVALID_FAMILY_NAME', 'Family name is required.'));
    }
    if (!VALID_CATEGORIES.has(cmd.category)) {
      return err(new DomainError('INVALID_CATEGORY', `Invalid category: ${cmd.category}`));
    }
    if (cmd.variants.length === 0) {
      return err(
        new DomainError(
          'MISSING_VARIANTS',
          'RawProductFamily must include at least one variant.',
        ),
      );
    }

    const now = cmd.syncedAt ?? new Date().toISOString();
    const variants: RawProductVariantDto[] = cmd.variants.map((v) => ({
      id: globalThis.crypto.randomUUID(),
      externalProductUid: v.externalProductUid.trim(),
      status: v.status,
      title: v.title.trim(),
      options: { ...v.options },
      colorHex: v.colorHex,
      weightGrams: v.weightGrams,
      dimensions: [...v.dimensions],
      isPrintable: v.isPrintable,
      isStockable: v.isStockable,
      supportedCountries: [...v.supportedCountries],
      notSupportedCountries: [...v.notSupportedCountries],
      isSelectedForOffers: v.isSelectedForOffers ?? v.status === 'ACTIVE',
      prices: normalizePrices(v.prices ?? []),
    }));

    const status: RawProductFamilyStatus = 'IMPORTED';
    const contentHash = computeFamilyContentHash({
      provider: cmd.provider,
      externalFamilyKey: cmd.externalFamilyKey.trim(),
      catalogUid: cmd.catalogUid.trim(),
      name: cmd.name.trim(),
      category: cmd.category,
      status,
      familyAttributes: { ...cmd.familyAttributes },
      variantAxes: [...cmd.variantAxes],
      variants,
    });

    return ok(
      new RawProductFamily({
        id: cmd.id ?? globalThis.crypto.randomUUID(),
        provider: cmd.provider,
        externalFamilyKey: cmd.externalFamilyKey.trim(),
        catalogUid: cmd.catalogUid.trim(),
        name: cmd.name.trim(),
        category: cmd.category,
        status,
        version: 1,
        contentHash,
        familyAttributes: { ...cmd.familyAttributes },
        variantAxes: [...cmd.variantAxes],
        variants,
        lastSyncedAt: now,
        createdAt: now,
        updatedAt: now,
      }),
    );
  }

  public static rehydrate(dto: RawProductFamilyDto): Result<RawProductFamily> {
    if (!VALID_STATUSES.has(dto.status)) {
      return err(new DomainError('INVALID_STATUS', `Invalid family status: ${dto.status}`));
    }
    if (!VALID_CATEGORIES.has(dto.category)) {
      return err(new DomainError('INVALID_CATEGORY', `Invalid category: ${dto.category}`));
    }
    return ok(
      new RawProductFamily({
        id: dto.id,
        provider: dto.provider,
        externalFamilyKey: dto.externalFamilyKey,
        catalogUid: dto.catalogUid,
        name: dto.name,
        category: dto.category,
        status: dto.status,
        version: dto.version,
        contentHash: dto.contentHash,
        familyAttributes: { ...dto.familyAttributes },
        variantAxes: [...dto.variantAxes],
        variants: dto.variants.map((v) => ({
          ...v,
          options: { ...v.options },
          dimensions: v.dimensions.map((d) => ({ ...d })),
          supportedCountries: [...v.supportedCountries],
          notSupportedCountries: [...v.notSupportedCountries],
          prices: v.prices.map((p) => ({ ...p })),
        })),
        lastSyncedAt: dto.lastSyncedAt,
        createdAt: dto.createdAt,
        updatedAt: dto.updatedAt,
      }),
    );
  }

  public mergeIngestion(
    cmd: IngestRawProductFamilyCommand,
  ): Result<RawProductFamilyMergeResult> {
    if (cmd.variants.length === 0) {
      return err(
        new DomainError(
          'MISSING_VARIANTS',
          'RawProductFamily ingestion must include at least one variant.',
        ),
      );
    }

    const now = cmd.syncedAt ?? new Date().toISOString();
    const existingByUid = new Map(
      this.props.variants.map((v) => [v.externalProductUid, v]),
    );
    const seenIncoming = new Set<string>();
    const nextVariants: RawProductVariantDto[] = [];

    for (const incoming of cmd.variants) {
      const uid = incoming.externalProductUid.trim();
      seenIncoming.add(uid);
      const prev = existingByUid.get(uid);
      nextVariants.push({
        id: prev?.id ?? globalThis.crypto.randomUUID(),
        externalProductUid: uid,
        status: incoming.status,
        title: incoming.title.trim(),
        options: { ...incoming.options },
        colorHex: incoming.colorHex,
        weightGrams: incoming.weightGrams,
        dimensions: [...incoming.dimensions],
        isPrintable: incoming.isPrintable,
        isStockable: incoming.isStockable,
        supportedCountries: [...incoming.supportedCountries],
        notSupportedCountries: [...incoming.notSupportedCountries],
        isSelectedForOffers:
          incoming.status === 'DISCONTINUED'
            ? false
            : prev?.isSelectedForOffers ??
              incoming.isSelectedForOffers ??
              incoming.status === 'ACTIVE',
        prices: mergePrices(prev?.prices ?? [], incoming.prices ?? []),
      });
    }

    for (const prev of this.props.variants) {
      if (seenIncoming.has(prev.externalProductUid)) continue;
      if (cmd.mergeVariantsOnly) {
        nextVariants.push({
          ...prev,
          options: { ...prev.options },
          dimensions: [...prev.dimensions],
          supportedCountries: [...prev.supportedCountries],
          notSupportedCountries: [...prev.notSupportedCountries],
          prices: [...prev.prices],
        });
      } else {
        nextVariants.push({
          ...prev,
          status: 'DISCONTINUED',
          isSelectedForOffers: false,
          options: { ...prev.options },
          dimensions: [...prev.dimensions],
          supportedCountries: [...prev.supportedCountries],
          notSupportedCountries: [...prev.notSupportedCountries],
          prices: [...prev.prices],
        });
      }
    }

    const nextName = this.props.name;
    const nextCategory = this.props.category;
    const nextCatalogUid =
      this.props.catalogUid === 'raw-catalog' && cmd.catalogUid !== 'raw-catalog'
        ? cmd.catalogUid
        : this.props.catalogUid;

    const newHash = computeFamilyContentHash({
      provider: this.props.provider,
      externalFamilyKey: this.props.externalFamilyKey,
      catalogUid: nextCatalogUid,
      name: nextName,
      category: nextCategory,
      status: this.props.status,
      familyAttributes: { ...cmd.familyAttributes },
      variantAxes: [...cmd.variantAxes],
      variants: nextVariants,
    });

    if (newHash === this.props.contentHash) {
      return ok({
        outcome: 'UNCHANGED',
        family: new RawProductFamily({
          ...this.props,
          lastSyncedAt: now,
        }),
      });
    }

    return ok({
      outcome: 'UPDATED',
      family: new RawProductFamily({
        ...this.props,
        catalogUid: nextCatalogUid,
        name: nextName,
        category: nextCategory,
        version: this.props.version + 1,
        contentHash: newHash,
        familyAttributes: { ...cmd.familyAttributes },
        variantAxes: [...cmd.variantAxes],
        variants: nextVariants,
        lastSyncedAt: now,
        updatedAt: now,
      }),
    });
  }

  public applyPrices(
    pricesByProductUid: Record<string, MarketPriceDto>,
    syncedAt?: string,
  ): Result<RawProductFamilyMergeResult> {
    const now = syncedAt ?? new Date().toISOString();
    const nextVariants = this.props.variants.map((variant) => {
      const price = pricesByProductUid[variant.externalProductUid];
      if (!price) {
        return { ...variant, prices: [...variant.prices] };
      }
      return {
        ...variant,
        prices: mergePrices(variant.prices, [price]),
      };
    });

    const newHash = computeFamilyContentHash({
      provider: this.props.provider,
      externalFamilyKey: this.props.externalFamilyKey,
      catalogUid: this.props.catalogUid,
      name: this.props.name,
      category: this.props.category,
      status: this.props.status,
      familyAttributes: this.props.familyAttributes,
      variantAxes: this.props.variantAxes,
      variants: nextVariants,
    });

    if (newHash === this.props.contentHash) {
      return ok({
        outcome: 'UNCHANGED',
        family: new RawProductFamily({
          ...this.props,
          lastSyncedAt: now,
        }),
      });
    }

    return ok({
      outcome: 'UPDATED',
      family: new RawProductFamily({
        ...this.props,
        version: this.props.version + 1,
        contentHash: newHash,
        variants: nextVariants,
        lastSyncedAt: now,
        updatedAt: now,
      }),
    });
  }

  public updateByOperator(
    cmd: UpdateRawProductFamilyCommand,
  ): Result<RawProductFamily> {
    if (cmd.status === 'ARCHIVED' && !cmd.isAdmin) {
      return err(
        new DomainError(
          'FORBIDDEN_ARCHIVE',
          'Only admin operators may archive a raw product family.',
        ),
      );
    }

    const nextName = cmd.name !== undefined ? cmd.name.trim() : this.props.name;
    if (!nextName) {
      return err(new DomainError('INVALID_FAMILY_NAME', 'Family name cannot be empty.'));
    }

    const nextCategory = cmd.category ?? this.props.category;
    if (!VALID_CATEGORIES.has(nextCategory)) {
      return err(new DomainError('INVALID_CATEGORY', `Invalid category: ${nextCategory}`));
    }

    const nextStatus = cmd.status ?? this.props.status;
    if (!VALID_STATUSES.has(nextStatus)) {
      return err(new DomainError('INVALID_STATUS', `Invalid status: ${nextStatus}`));
    }

    let nextVariants = this.props.variants;
    if (cmd.variantSelections && cmd.variantSelections.length > 0) {
      const patchByUid = new Map<string, boolean>();
      for (const patch of cmd.variantSelections) {
        patchByUid.set(patch.externalProductUid.trim(), patch.isSelectedForOffers);
      }

      const knownUids = new Set(this.props.variants.map((v) => v.externalProductUid));
      for (const uid of patchByUid.keys()) {
        if (!knownUids.has(uid)) {
          return err(
            new DomainError(
              'VARIANT_NOT_FOUND',
              `Variant ${uid} does not belong to family ${this.id}.`,
            ),
          );
        }
      }

      nextVariants = this.props.variants.map((v) => {
        const override = patchByUid.get(v.externalProductUid);
        if (override === undefined) return v;
        return {
          ...v,
          isSelectedForOffers: override,
        };
      });
    }

    const newHash = computeFamilyContentHash({
      provider: this.props.provider,
      externalFamilyKey: this.props.externalFamilyKey,
      catalogUid: this.props.catalogUid,
      name: nextName,
      category: nextCategory,
      status: nextStatus,
      familyAttributes: this.props.familyAttributes,
      variantAxes: this.props.variantAxes,
      variants: nextVariants,
    });

    if (newHash === this.props.contentHash) {
      return ok(this);
    }

    const now = new Date().toISOString();
    return ok(
      new RawProductFamily({
        ...this.props,
        name: nextName,
        category: nextCategory,
        status: nextStatus,
        variants: nextVariants,
        version: this.props.version + 1,
        contentHash: newHash,
        updatedAt: now,
      }),
    );
  }

  public toDto(): RawProductFamilyDto {
    const variantsCopy = this.props.variants.map((v) => ({
      ...v,
      options: { ...v.options },
      dimensions: v.dimensions.map((d) => ({ ...d })),
      supportedCountries: [...v.supportedCountries],
      notSupportedCountries: [...v.notSupportedCountries],
      prices: v.prices.map((p) => ({ ...p })),
    }));
    return {
      id: this.props.id,
      provider: this.props.provider,
      externalFamilyKey: this.props.externalFamilyKey,
      catalogUid: this.props.catalogUid,
      name: this.props.name,
      category: this.props.category,
      status: this.props.status,
      version: this.props.version,
      contentHash: this.props.contentHash,
      familyAttributes: { ...this.props.familyAttributes },
      variantAxes: [...this.props.variantAxes],
      basePriceSummaries: computeBasePriceSummaries(variantsCopy),
      variants: variantsCopy as RawProductFamilyDto['variants'],
      lastSyncedAt: this.props.lastSyncedAt,
      createdAt: this.props.createdAt,
      updatedAt: this.props.updatedAt,
    };
  }
}

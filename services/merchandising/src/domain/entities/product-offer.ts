import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  AdminSpecOverrideDto,
  CatalogVariantPriceQuoteDto,
  OfferCreativeBindingDto,
  OfferPricingConfigDto,
  OfferStatus,
  OfferVariantSnapshotDto,
  ProductOfferDto,
  ProviderId,
  PublishingEligibility,
} from '@cilqe/generated-types';
import {
  computeOfferMarginSummary,
  hasCompleteCreativeForReview,
  validateCreativeBinding,
} from './pricing-margin.js';
import {
  applyPriceQuotesToSnapshots,
  normalizeMarketCode,
  normalizeVariantSnapshots,
  pruneVariantSnapshots,
} from './variant-snapshot.js';

export interface CreateProductOfferInput {
  readonly title: string;
  readonly provider: ProviderId;
  readonly catalogUid: string;
  readonly externalFamilyKey: string;
  readonly country: string;
  readonly currency: string;
  readonly familyName: string;
  readonly brand?: string | null;
  readonly printPlacementLabel?: string | null;
  readonly fabricSummary?: string | null;
  readonly familyAttributes: Record<string, string>;
  readonly variantAxes: readonly string[];
  readonly variants: readonly OfferVariantSnapshotDto[];
  readonly productTemplateId?: string | null;
  readonly publishingEligibility?: PublishingEligibility;
  readonly unverifiedPrintSpecWarnings?: readonly string[];
  readonly adminSpecOverride?: AdminSpecOverrideDto | null;
  readonly createdBy: string;
}

export interface UpdateProductOfferInput {
  readonly title?: string;
  readonly variantUids?: readonly string[];
}

export class ProductOffer {
  private constructor(private props: ProductOfferDto) {}

  public get id(): string {
    return this.props.id;
  }

  public get status(): OfferStatus {
    return this.props.status;
  }

  public get country(): string {
    return this.props.country;
  }

  public get currency(): string {
    return this.props.currency;
  }

  public get variants(): readonly OfferVariantSnapshotDto[] {
    return this.props.variants;
  }

  public static create(input: CreateProductOfferInput): Result<ProductOffer> {
    const title = input.title.trim();
    if (!title || title.length > 200) {
      return err(
        new DomainError('INVALID_TITLE', 'Offer title must be between 1 and 200 characters.'),
      );
    }

    const market = normalizeMarketCode(input.country, input.currency);
    if (!market.ok) return market;

    const normalizedVariants = normalizeVariantSnapshots(
      input.variants,
      market.value.currency,
    );
    if (!normalizedVariants.ok) return normalizedVariants;

    const now = new Date().toISOString();
    return ok(
      new ProductOffer({
        id: globalThis.crypto.randomUUID(),
        title,
        status: 'DRAFT',
        provider: input.provider,
        catalogUid: input.catalogUid.trim(),
        externalFamilyKey: input.externalFamilyKey.trim(),
        country: market.value.country,
        currency: market.value.currency,
        familyName: input.familyName.trim(),
        brand: input.brand ?? null,
        printPlacementLabel: input.printPlacementLabel ?? null,
        fabricSummary: input.fabricSummary ?? null,
        familyAttributes: { ...input.familyAttributes },
        variantAxes: [...input.variantAxes],
        variants: normalizedVariants.value,
        pricing: null,
        marginSummary: null,
        creativeBinding: null,
        productTemplateId: input.productTemplateId ?? null,
        publishingEligibility: input.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: [...(input.unverifiedPrintSpecWarnings ?? [])],
        adminSpecOverride: input.adminSpecOverride
          ? structuredClone(input.adminSpecOverride)
          : null,
        createdBy: input.createdBy.trim() || 'unknown',
        createdAt: now,
        updatedAt: now,
      }),
    );
  }

  public static rehydrate(dto: ProductOfferDto): Result<ProductOffer> {
    const normalizedVariants = normalizeVariantSnapshots(dto.variants, dto.currency);
    if (!normalizedVariants.ok) return normalizedVariants;

    let marginSummary = dto.marginSummary ?? null;
    if (dto.pricing) {
      const marginRes = computeOfferMarginSummary(
        normalizedVariants.value,
        dto.pricing,
        dto.currency,
      );
      if (marginRes.ok) {
        marginSummary = marginRes.value;
      }
    }

    return ok(
      new ProductOffer({
        ...dto,
        status: dto.status ?? 'DRAFT',
        familyAttributes: { ...dto.familyAttributes },
        variantAxes: [...dto.variantAxes],
        variants: normalizedVariants.value,
        pricing: dto.pricing ? structuredClone(dto.pricing) : null,
        marginSummary,
        creativeBinding: dto.creativeBinding ? structuredClone(dto.creativeBinding) : null,
        productTemplateId: dto.productTemplateId ?? null,
        publishingEligibility: dto.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: [...(dto.unverifiedPrintSpecWarnings ?? [])],
        adminSpecOverride: dto.adminSpecOverride ? structuredClone(dto.adminSpecOverride) : null,
      }),
    );
  }

  public update(input: UpdateProductOfferInput): Result<void> {
    let nextTitle = this.props.title;
    if (input.title !== undefined) {
      const trimmed = input.title.trim();
      if (!trimmed || trimmed.length > 200) {
        return err(
          new DomainError(
            'INVALID_TITLE',
            'Offer title must be between 1 and 200 characters.',
          ),
        );
      }
      nextTitle = trimmed;
    }

    let nextVariants = this.props.variants;
    let nextStatus = this.props.status;
    let nextMargin = this.props.marginSummary;

    if (input.variantUids !== undefined) {
      const pruned = pruneVariantSnapshots(this.props.variants, input.variantUids);
      if (!pruned.ok) return pruned;
      nextVariants = pruned.value;
      nextStatus = 'DRAFT';

      if (this.props.pricing) {
        const marginRes = computeOfferMarginSummary(
          nextVariants,
          this.props.pricing,
          this.props.currency,
        );
        if (marginRes.ok) {
          nextMargin = marginRes.value;
        }
      }
    }

    this.props = {
      ...this.props,
      title: nextTitle,
      status: nextStatus,
      variants: nextVariants,
      marginSummary: nextMargin,
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public refreshPrices(input: {
    country: string;
    currency: string;
    quotes: readonly CatalogVariantPriceQuoteDto[];
  }): Result<void> {
    const market = normalizeMarketCode(input.country, input.currency);
    if (!market.ok) return market;

    if (
      market.value.country !== this.props.country ||
      market.value.currency !== this.props.currency
    ) {
      return err(
        new DomainError(
          'MARKET_MISMATCH',
          `Offer market ${this.props.country}/${this.props.currency} does not match ${market.value.country}/${market.value.currency}.`,
        ),
      );
    }

    const updatedVariants = applyPriceQuotesToSnapshots(
      this.props.variants,
      this.props.country,
      this.props.currency,
      input.quotes,
    );

    let nextMargin = this.props.marginSummary;
    if (this.props.pricing) {
      const marginRes = computeOfferMarginSummary(
        updatedVariants,
        this.props.pricing,
        this.props.currency,
      );
      if (marginRes.ok) {
        nextMargin = marginRes.value;
      }
    }

    // Supplier base cost refresh requires re-verification before Stage 3 HITL
    this.props = {
      ...this.props,
      status: 'DRAFT',
      variants: updatedVariants,
      marginSummary: nextMargin,
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public setPricing(config: OfferPricingConfigDto): Result<void> {
    const normalizedConfig: OfferPricingConfigDto = {
      strategy: config.strategy,
      uniformRetailPriceCents: config.uniformRetailPriceCents,
      variantRetailPrices: { ...config.variantRetailPrices },
      estimatedShippingCents: config.estimatedShippingCents,
      channelFeeBps: config.channelFeeBps,
      fixedChannelFeeCents: config.fixedChannelFeeCents,
      targetMinMarginBps: config.targetMinMarginBps,
    };
    const marginRes = computeOfferMarginSummary(
      this.props.variants,
      normalizedConfig,
      this.props.currency,
    );
    if (!marginRes.ok) return marginRes;

    this.props = {
      ...this.props,
      status: 'DRAFT',
      pricing: normalizedConfig,
      marginSummary: marginRes.value,
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public setCreativeBinding(binding: OfferCreativeBindingDto): Result<void> {
    const validated = validateCreativeBinding(binding);
    if (!validated.ok) return validated;

    this.props = {
      ...this.props,
      status: 'DRAFT',
      creativeBinding: validated.value,
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public transitionStatus(nextStatus: OfferStatus): Result<void> {
    if (nextStatus === 'DRAFT') {
      this.props = {
        ...this.props,
        status: 'DRAFT',
        updatedAt: new Date().toISOString(),
      };
      return ok(undefined);
    }

    if (this.props.publishingEligibility === 'BLOCKED') {
      return err(
        new DomainError(
          'UNVERIFIED_STRUCTURAL_PRINT_SPEC',
          'TIER_3_STRUCTURAL offer requires a verified supplier guide or physical sample verification before marking Ready for Review.',
        ),
      );
    }

    if (!this.props.pricing || !this.props.marginSummary) {
      return err(
        new DomainError(
          'MARGIN_BELOW_FLOOR',
          'Retail pricing must be configured before marking Ready for Review.',
        ),
      );
    }

    if (!this.props.marginSummary.allVariantsMeetFloor) {
      return err(
        new DomainError(
          'MARGIN_BELOW_FLOOR',
          `Minimum gross margin (${this.props.marginSummary.minMarginBps} bps) is below floor (${this.props.marginSummary.targetMinMarginBps} bps).`,
        ),
      );
    }

    if (!hasCompleteCreativeForReview(this.props.creativeBinding)) {
      return err(
        new DomainError(
          'CREATIVE_BINDING_INCOMPLETE',
          'A default artwork placement and primary mockup are required before marking Ready for Review.',
        ),
      );
    }

    this.props = {
      ...this.props,
      status: 'READY_FOR_REVIEW',
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public toDto(): ProductOfferDto {
    return structuredClone(this.props);
  }
}

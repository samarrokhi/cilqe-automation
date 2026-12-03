import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  CatalogVariantPriceQuoteDto,
  OfferVariantSnapshotDto,
  ProductOfferDto,
  ProviderId,
} from '@cilqe/generated-types';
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
        createdBy: input.createdBy.trim() || 'unknown',
        createdAt: now,
        updatedAt: now,
      }),
    );
  }

  public static rehydrate(dto: ProductOfferDto): Result<ProductOffer> {
    const normalizedVariants = normalizeVariantSnapshots(dto.variants, dto.currency);
    if (!normalizedVariants.ok) return normalizedVariants;
    return ok(
      new ProductOffer({
        ...dto,
        familyAttributes: { ...dto.familyAttributes },
        variantAxes: [...dto.variantAxes],
        variants: normalizedVariants.value,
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
    if (input.variantUids !== undefined) {
      const pruned = pruneVariantSnapshots(this.props.variants, input.variantUids);
      if (!pruned.ok) return pruned;
      nextVariants = pruned.value;
    }

    this.props = {
      ...this.props,
      title: nextTitle,
      variants: nextVariants,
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

    this.props = {
      ...this.props,
      variants: applyPriceQuotesToSnapshots(
        this.props.variants,
        this.props.country,
        this.props.currency,
        input.quotes,
      ),
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public toDto(): ProductOfferDto {
    return structuredClone(this.props);
  }
}

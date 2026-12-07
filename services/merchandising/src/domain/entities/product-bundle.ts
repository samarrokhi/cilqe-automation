import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  AddBundleItemRequest,
  BundlePricingConfigDto,
  CatalogVariantPriceQuoteDto,
  OfferCreativeBindingDto,
  OfferStatus,
  ProductBundleDto,
  ProductBundleItemDto,
} from '@cilqe/generated-types';
import {
  computeBundleMarginSummary,
  hasCompleteCreativeForReview,
  validateCreativeBinding,
} from './pricing-margin.js';
import {
  applyPriceQuotesToSnapshots,
  normalizeMarketCode,
  normalizeVariantSnapshots,
  pruneVariantSnapshots,
  toNonEmptySnapshots,
} from './variant-snapshot.js';

export type AddBundleItemInput = AddBundleItemRequest & {
  readonly productTemplateId?: string | null;
};

export interface CreateProductBundleInput {
  readonly title: string;
  readonly country: string;
  readonly currency: string;
  readonly initialItem?: AddBundleItemInput;
  readonly createdBy: string;
}

export interface UpdateBundleItemInput {
  readonly label?: string;
  readonly quantity?: number;
  readonly variantUids?: readonly string[];
}

export class ProductBundle {
  private constructor(private props: ProductBundleDto) {}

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

  public get items(): readonly ProductBundleItemDto[] {
    return this.props.items;
  }

  public static create(input: CreateProductBundleInput): Result<ProductBundle> {
    const title = input.title.trim();
    if (!title || title.length > 200) {
      return err(
        new DomainError('INVALID_TITLE', 'Bundle title must be between 1 and 200 characters.'),
      );
    }

    const market = normalizeMarketCode(input.country, input.currency);
    if (!market.ok) return market;

    const now = new Date().toISOString();
    const bundle = new ProductBundle({
      id: globalThis.crypto.randomUUID(),
      title,
      status: 'DRAFT',
      country: market.value.country,
      currency: market.value.currency,
      items: [],
      pricing: null,
      marginSummary: null,
      createdBy: input.createdBy.trim() || 'unknown',
      createdAt: now,
      updatedAt: now,
    });

    if (input.initialItem) {
      const added = bundle.addItem(input.initialItem);
      if (!added.ok) return added;
    }

    return ok(bundle);
  }

  public static rehydrate(dto: ProductBundleDto): Result<ProductBundle> {
    const items: ProductBundleItemDto[] = [];
    for (const item of dto.items) {
      const variantsRes = toNonEmptySnapshots(
        item.variants.map((v) => ({
          ...v,
          options: { ...v.options },
          dimensions: v.dimensions.map((d) => ({ ...d })),
          supportedCountries: [...v.supportedCountries],
          notSupportedCountries: [...v.notSupportedCountries],
        })),
      );
      if (!variantsRes.ok) return variantsRes;
      items.push({
        ...item,
        familyAttributes: { ...item.familyAttributes },
        variantAxes: [...item.variantAxes],
        variants: variantsRes.value,
        creativeBinding: item.creativeBinding ? structuredClone(item.creativeBinding) : null,
        productTemplateId: item.productTemplateId ?? null,
      });
    }
    items.sort((a, b) => a.position - b.position);

    const marginSummary = dto.pricing
      ? computeBundleMarginSummary(items, dto.pricing, dto.currency)
      : (dto.marginSummary ?? null);

    return ok(
      new ProductBundle({
        ...dto,
        status: dto.status ?? 'DRAFT',
        items,
        pricing: dto.pricing ? structuredClone(dto.pricing) : null,
        marginSummary,
      }),
    );
  }

  public rename(title: string): Result<void> {
    const trimmed = title.trim();
    if (!trimmed || trimmed.length > 200) {
      return err(
        new DomainError('INVALID_TITLE', 'Bundle title must be between 1 and 200 characters.'),
      );
    }
    this.props = {
      ...this.props,
      title: trimmed,
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public addItem(input: AddBundleItemInput): Result<ProductBundleItemDto> {
    const itemMarket = normalizeMarketCode(input.country, input.currency);
    if (!itemMarket.ok) return itemMarket;

    if (
      itemMarket.value.country !== this.props.country ||
      itemMarket.value.currency !== this.props.currency
    ) {
      return err(
        new DomainError(
          'MARKET_MISMATCH',
          `Item market ${itemMarket.value.country}/${itemMarket.value.currency} does not match bundle market ${this.props.country}/${this.props.currency}.`,
        ),
      );
    }

    const quantity = input.quantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1) {
      return err(
        new DomainError('INVALID_QUANTITY', 'Bundle item quantity must be an integer >= 1.'),
      );
    }

    const label = (input.label ?? input.familyName).trim();
    if (!label || label.length > 200) {
      return err(
        new DomainError(
          'INVALID_LABEL',
          'Bundle item label must be between 1 and 200 characters.',
        ),
      );
    }

    const normalizedVariants = normalizeVariantSnapshots(
      input.variants,
      this.props.currency,
    );
    if (!normalizedVariants.ok) return normalizedVariants;

    const nextPosition =
      this.props.items.length === 0
        ? 0
        : Math.max(...this.props.items.map((i) => i.position)) + 1;
    const now = new Date().toISOString();

    const item: ProductBundleItemDto = {
      id: globalThis.crypto.randomUUID(),
      bundleId: this.props.id,
      position: nextPosition,
      label,
      quantity,
      provider: input.provider,
      catalogUid: input.catalogUid.trim(),
      externalFamilyKey: input.externalFamilyKey.trim(),
      familyName: input.familyName.trim(),
      brand: input.brand ?? null,
      printPlacementLabel: input.printPlacementLabel ?? null,
      fabricSummary: input.fabricSummary ?? null,
      familyAttributes: { ...input.familyAttributes },
      variantAxes: [...input.variantAxes],
      variants: normalizedVariants.value,
      creativeBinding: null,
      productTemplateId: input.productTemplateId ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const nextItems = [...this.props.items, item];
    const nextMargin = this.props.pricing
      ? computeBundleMarginSummary(nextItems, this.props.pricing, this.props.currency)
      : this.props.marginSummary;

    this.props = {
      ...this.props,
      status: 'DRAFT',
      items: nextItems,
      marginSummary: nextMargin,
      updatedAt: now,
    };
    return ok(item);
  }

  public updateItem(itemId: string, input: UpdateBundleItemInput): Result<void> {
    const idx = this.props.items.findIndex((i) => i.id === itemId);
    if (idx === -1) {
      return err(
        new DomainError('BUNDLE_ITEM_NOT_FOUND', `Bundle item ${itemId} was not found.`),
      );
    }

    const current = this.props.items[idx]!;
    let nextLabel = current.label;
    if (input.label !== undefined) {
      const trimmed = input.label.trim();
      if (!trimmed || trimmed.length > 200) {
        return err(
          new DomainError(
            'INVALID_LABEL',
            'Bundle item label must be between 1 and 200 characters.',
          ),
        );
      }
      nextLabel = trimmed;
    }

    let nextQuantity = current.quantity;
    if (input.quantity !== undefined) {
      if (!Number.isInteger(input.quantity) || input.quantity < 1) {
        return err(
          new DomainError(
            'INVALID_QUANTITY',
            'Bundle item quantity must be an integer >= 1.',
          ),
        );
      }
      nextQuantity = input.quantity;
    }

    let nextVariants = current.variants;
    if (input.variantUids !== undefined) {
      const pruned = pruneVariantSnapshots(current.variants, input.variantUids);
      if (!pruned.ok) return pruned;
      nextVariants = pruned.value;
    }

    const now = new Date().toISOString();
    const updatedItem: ProductBundleItemDto = {
      ...current,
      label: nextLabel,
      quantity: nextQuantity,
      variants: nextVariants,
      updatedAt: now,
    };

    const nextItems = [...this.props.items];
    nextItems[idx] = updatedItem;
    const nextMargin = this.props.pricing
      ? computeBundleMarginSummary(nextItems, this.props.pricing, this.props.currency)
      : this.props.marginSummary;

    this.props = {
      ...this.props,
      status: 'DRAFT',
      items: nextItems,
      marginSummary: nextMargin,
      updatedAt: now,
    };
    return ok(undefined);
  }

  public removeItem(itemId: string): Result<void> {
    const exists = this.props.items.some((i) => i.id === itemId);
    if (!exists) {
      return err(
        new DomainError('BUNDLE_ITEM_NOT_FOUND', `Bundle item ${itemId} was not found.`),
      );
    }

    const remaining = this.props.items
      .filter((i) => i.id !== itemId)
      .map((item, position) => ({ ...item, position }));

    const nextMargin = this.props.pricing
      ? computeBundleMarginSummary(remaining, this.props.pricing, this.props.currency)
      : this.props.marginSummary;

    this.props = {
      ...this.props,
      status: 'DRAFT',
      items: remaining,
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
          `Bundle market ${this.props.country}/${this.props.currency} does not match ${market.value.country}/${market.value.currency}.`,
        ),
      );
    }

    const now = new Date().toISOString();
    const nextItems = this.props.items.map((item) => ({
      ...item,
      variants: applyPriceQuotesToSnapshots(
        item.variants,
        this.props.country,
        this.props.currency,
        input.quotes,
      ),
      updatedAt: now,
    }));

    const nextMargin = this.props.pricing
      ? computeBundleMarginSummary(nextItems, this.props.pricing, this.props.currency)
      : this.props.marginSummary;

    this.props = {
      ...this.props,
      status: 'DRAFT',
      items: nextItems,
      marginSummary: nextMargin,
      updatedAt: now,
    };
    return ok(undefined);
  }

  public setPricing(config: BundlePricingConfigDto): Result<void> {
    const normalized: BundlePricingConfigDto = {
      bundleRetailPriceCents: config.bundleRetailPriceCents,
      estimatedShippingCents: config.estimatedShippingCents,
      channelFeeBps: config.channelFeeBps,
      fixedChannelFeeCents: config.fixedChannelFeeCents,
      targetMinMarginBps: config.targetMinMarginBps,
    };
    const marginSummary = computeBundleMarginSummary(
      this.props.items,
      normalized,
      this.props.currency,
    );
    this.props = {
      ...this.props,
      status: 'DRAFT',
      pricing: normalized,
      marginSummary,
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public setItemCreativeBinding(
    itemId: string,
    binding: OfferCreativeBindingDto,
  ): Result<void> {
    const idx = this.props.items.findIndex((i) => i.id === itemId);
    if (idx === -1) {
      return err(
        new DomainError('BUNDLE_ITEM_NOT_FOUND', `Bundle item ${itemId} was not found.`),
      );
    }
    const validated = validateCreativeBinding(binding);
    if (!validated.ok) return validated;

    const now = new Date().toISOString();
    const nextItems = [...this.props.items];
    nextItems[idx] = {
      ...nextItems[idx]!,
      creativeBinding: validated.value,
      updatedAt: now,
    };

    this.props = {
      ...this.props,
      status: 'DRAFT',
      items: nextItems,
      updatedAt: now,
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

    if (this.props.items.length === 0) {
      return err(
        new DomainError(
          'BUNDLE_EMPTY',
          'Bundle must contain at least one item before marking Ready for Review.',
        ),
      );
    }

    if (!this.props.pricing || !this.props.marginSummary) {
      return err(
        new DomainError(
          'MARGIN_BELOW_FLOOR',
          'Bundle retail pricing must be configured before marking Ready for Review.',
        ),
      );
    }

    if (!this.props.marginSummary.meetsFloor) {
      return err(
        new DomainError(
          'MARGIN_BELOW_FLOOR',
          `Worst-case bundle gross margin (${this.props.marginSummary.worstCaseGrossMarginBps} bps) is below floor (${this.props.marginSummary.targetMinMarginBps} bps).`,
        ),
      );
    }

    for (const item of this.props.items) {
      if (!hasCompleteCreativeForReview(item.creativeBinding)) {
        return err(
          new DomainError(
            'CREATIVE_BINDING_INCOMPLETE',
            `Bundle item "${item.label}" requires a default artwork placement and primary mockup.`,
          ),
        );
      }
    }

    this.props = {
      ...this.props,
      status: 'READY_FOR_REVIEW',
      updatedAt: new Date().toISOString(),
    };
    return ok(undefined);
  }

  public toDto(): ProductBundleDto {
    return structuredClone(this.props);
  }
}

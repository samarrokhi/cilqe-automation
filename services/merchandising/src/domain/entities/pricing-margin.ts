import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  BundleMarginSummaryDto,
  BundlePricingConfigDto,
  MarginSummaryDto,
  OfferCreativeBindingDto,
  OfferPricingConfigDto,
  OfferVariantSnapshotDto,
  ProductBundleItemDto,
  VariantMarginDto,
} from '@cilqe/generated-types';

export function computeSingleVariantMargin(input: {
  readonly externalProductUid: string;
  readonly retailPriceCents: number;
  readonly unitCostCents: number;
  readonly estimatedShippingCents: number;
  readonly channelFeeBps: number;
  readonly fixedChannelFeeCents: number;
  readonly targetMinMarginBps: number;
}): VariantMarginDto {
  const channelFeeCents =
    Math.round((input.retailPriceCents * input.channelFeeBps) / 10000) +
    input.fixedChannelFeeCents;
  const netProfitCents =
    input.retailPriceCents -
    input.unitCostCents -
    input.estimatedShippingCents -
    channelFeeCents;
  const grossMarginBps =
    input.retailPriceCents > 0
      ? Math.floor((netProfitCents * 10000) / input.retailPriceCents)
      : -10000;

  return {
    externalProductUid: input.externalProductUid,
    retailPriceCents: input.retailPriceCents,
    unitCostCents: input.unitCostCents,
    estimatedShippingCents: input.estimatedShippingCents,
    channelFeeCents,
    netProfitCents,
    grossMarginBps,
    meetsFloor: grossMarginBps >= input.targetMinMarginBps,
  };
}

export function computeOfferMarginSummary(
  variants: readonly OfferVariantSnapshotDto[],
  pricing: OfferPricingConfigDto,
  currency: string,
): Result<MarginSummaryDto> {
  if (pricing.strategy === 'UNIFORM') {
    if (
      pricing.uniformRetailPriceCents === null ||
      !Number.isInteger(pricing.uniformRetailPriceCents) ||
      pricing.uniformRetailPriceCents <= 0
    ) {
      return err(
        new DomainError(
          'INVALID_PRICING_CONFIG',
          'uniformRetailPriceCents must be a positive integer for UNIFORM pricing.',
        ),
      );
    }
  }

  const variantMargins: VariantMarginDto[] = [];
  for (const variant of variants) {
    const retail =
      pricing.strategy === 'UNIFORM'
        ? pricing.uniformRetailPriceCents!
        : pricing.variantRetailPrices[variant.externalProductUid];

    if (retail === undefined || !Number.isInteger(retail) || retail <= 0) {
      return err(
        new DomainError(
          'MISSING_VARIANT_RETAIL_PRICE',
          `Retail price missing or invalid for variant ${variant.externalProductUid}.`,
        ),
      );
    }

    variantMargins.push(
      computeSingleVariantMargin({
        externalProductUid: variant.externalProductUid,
        retailPriceCents: retail,
        unitCostCents: variant.unitCostCents,
        estimatedShippingCents: pricing.estimatedShippingCents,
        channelFeeBps: pricing.channelFeeBps,
        fixedChannelFeeCents: pricing.fixedChannelFeeCents,
        targetMinMarginBps: pricing.targetMinMarginBps,
      }),
    );
  }

  const margins = variantMargins.map((v) => v.grossMarginBps);
  const profits = variantMargins.map((v) => v.netProfitCents);

  return ok({
    currency,
    targetMinMarginBps: pricing.targetMinMarginBps,
    minMarginBps: Math.min(...margins),
    maxMarginBps: Math.max(...margins),
    minNetProfitCents: Math.min(...profits),
    maxNetProfitCents: Math.max(...profits),
    allVariantsMeetFloor: variantMargins.every((v) => v.meetsFloor),
    variants: variantMargins,
  });
}

export function computeBundleMarginSummary(
  items: readonly ProductBundleItemDto[],
  pricing: BundlePricingConfigDto,
  currency: string,
): BundleMarginSummaryDto {
  const worstCaseUnitCostCents = items.reduce((acc, item) => {
    const maxVariantCost = Math.max(...item.variants.map((v) => v.unitCostCents));
    return acc + item.quantity * maxVariantCost;
  }, 0);

  const channelFeeCents =
    Math.round((pricing.bundleRetailPriceCents * pricing.channelFeeBps) / 10000) +
    pricing.fixedChannelFeeCents;
  const worstCaseNetProfitCents =
    pricing.bundleRetailPriceCents -
    worstCaseUnitCostCents -
    pricing.estimatedShippingCents -
    channelFeeCents;
  const worstCaseGrossMarginBps =
    pricing.bundleRetailPriceCents > 0
      ? Math.floor((worstCaseNetProfitCents * 10000) / pricing.bundleRetailPriceCents)
      : -10000;

  return {
    currency,
    targetMinMarginBps: pricing.targetMinMarginBps,
    bundleRetailPriceCents: pricing.bundleRetailPriceCents,
    worstCaseUnitCostCents,
    estimatedShippingCents: pricing.estimatedShippingCents,
    channelFeeCents,
    worstCaseNetProfitCents,
    worstCaseGrossMarginBps,
    meetsFloor: worstCaseGrossMarginBps >= pricing.targetMinMarginBps,
  };
}

export function validateCreativeBinding(
  binding: OfferCreativeBindingDto,
): Result<OfferCreativeBindingDto> {
  if (binding.placements.length === 0) {
    return err(
      new DomainError(
        'CREATIVE_BINDING_INCOMPLETE',
        'At least one artwork placement is required.',
      ),
    );
  }

  const seenPlacements = new Set<string>();
  for (const p of binding.placements) {
    if (seenPlacements.has(p.placement)) {
      return err(
        new DomainError(
          'DUPLICATE_PLACEMENT',
          `Duplicate artwork placement "${p.placement}".`,
        ),
      );
    }
    seenPlacements.add(p.placement);
    if (p.scale < 0.25 || p.scale > 2.0) {
      return err(
        new DomainError('INVALID_PLACEMENT_SCALE', 'Placement scale must be within 0.25..2.0.'),
      );
    }
  }

  if (
    binding.primaryMockupAssetId !== null &&
    !binding.mockupAssetIds.includes(binding.primaryMockupAssetId)
  ) {
    return err(
      new DomainError(
        'INVALID_PRIMARY_MOCKUP',
        'primaryMockupAssetId must be included in mockupAssetIds.',
      ),
    );
  }

  const normalizedPlacements = binding.placements.map((p) => ({
    ...p,
  })) as unknown as OfferCreativeBindingDto['placements'];

  return ok({
    placements: normalizedPlacements,
    mockupAssetIds: [...binding.mockupAssetIds],
    primaryMockupAssetId: binding.primaryMockupAssetId,
  });
}

export function hasCompleteCreativeForReview(
  binding: OfferCreativeBindingDto | null,
): boolean {
  if (!binding) return false;
  const hasDefault = binding.placements.some((p) => p.placement === 'default');
  if (!hasDefault) return false;
  if (!binding.primaryMockupAssetId) return false;
  return binding.mockupAssetIds.includes(binding.primaryMockupAssetId);
}

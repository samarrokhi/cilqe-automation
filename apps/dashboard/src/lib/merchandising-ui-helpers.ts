import type {
  BlankCategory,
  BundleMarginSummaryDto,
  BundlePricingConfigDto,
  MarginSummaryDto,
  OfferPricingConfigDto,
  OfferVariantSnapshotDto,
  ProductBundleItemDto,
  ProductOfferDto,
  VariantMarginDto,
} from '@cilqe/generated-types';

export function formatMoney(cents: number, currency: string): string {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Unknown';
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'Unknown';
  const diffMs = Date.now() - ts;
  if (diffMs < 60_000) return 'just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function inferCategoryFromOffer(offer: ProductOfferDto): BlankCategory {
  const hay = `${offer.catalogUid} ${offer.familyName}`.toLowerCase();
  if (hay.includes('mug')) return 'mug';
  if (hay.includes('hoodie') || hay.includes('sweatshirt')) return 'hoodie';
  if (hay.includes('poster') || hay.includes('canvas')) return 'poster';
  if (hay.includes('tote')) return 'tote';
  if (hay.includes('phone')) return 'phone-case';
  if (hay.includes('pillow')) return 'pillow';
  return 't-shirt';
}

export function extractVariantDisplay(v: OfferVariantSnapshotDto): {
  colorName: string;
  colorSlug: string;
  sizeName: string | null;
} {
  const rawColor =
    v.options?.GarmentColor ??
    v.options?.FrameColor ??
    v.options?.Color ??
    v.title.split('/')[0]?.trim() ??
    v.title;
  const colorSlug =
    rawColor
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'color';

  const sizeName =
    v.options?.GarmentSize ??
    v.options?.MugSize ??
    v.options?.UnifiedPaperFormat ??
    v.options?.PaperFormat ??
    v.options?.PhoneModel ??
    v.options?.Size ??
    (v.title.includes('/') ? v.title.split('/').slice(1).join('/').trim() : null);

  return {
    colorName: rawColor,
    colorSlug,
    sizeName: sizeName || null,
  };
}

export function computeLiveVariantMargin(input: {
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

export function computeLiveOfferMarginSummary(
  variants: readonly OfferVariantSnapshotDto[],
  pricing: OfferPricingConfigDto,
  currency: string,
): MarginSummaryDto | null {
  if (variants.length === 0) return null;
  if (pricing.strategy === 'UNIFORM') {
    if (
      pricing.uniformRetailPriceCents === null ||
      !Number.isFinite(pricing.uniformRetailPriceCents) ||
      pricing.uniformRetailPriceCents <= 0
    ) {
      return null;
    }
  }

  const variantMargins: VariantMarginDto[] = [];
  for (const variant of variants) {
    const retail =
      pricing.strategy === 'UNIFORM'
        ? pricing.uniformRetailPriceCents!
        : pricing.variantRetailPrices[variant.externalProductUid];
    if (!retail || !Number.isFinite(retail) || retail <= 0) {
      return null;
    }
    variantMargins.push(
      computeLiveVariantMargin({
        externalProductUid: variant.externalProductUid,
        retailPriceCents: Math.round(retail),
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

  return {
    currency,
    targetMinMarginBps: pricing.targetMinMarginBps,
    minMarginBps: Math.min(...margins),
    maxMarginBps: Math.max(...margins),
    minNetProfitCents: Math.min(...profits),
    maxNetProfitCents: Math.max(...profits),
    allVariantsMeetFloor: variantMargins.every((v) => v.meetsFloor),
    variants: variantMargins,
  };
}

export function computeLiveBundleMarginSummary(
  items: readonly ProductBundleItemDto[],
  pricing: BundlePricingConfigDto,
  currency: string,
): BundleMarginSummaryDto | null {
  if (
    items.length === 0 ||
    !Number.isFinite(pricing.bundleRetailPriceCents) ||
    pricing.bundleRetailPriceCents <= 0
  ) {
    return null;
  }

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

/**
 * Exact minimum integer retail price in cents that meets `targetMinMarginBps`
 * under `computeLiveVariantMargin` integer rounding rules.
 */
export function computeMinRetailCentsForMarginFloor(input: {
  readonly unitCostCents: number;
  readonly estimatedShippingCents: number;
  readonly channelFeeBps: number;
  readonly fixedChannelFeeCents: number;
  readonly targetMinMarginBps: number;
}): number {
  const denominator = 1 - (input.channelFeeBps + input.targetMinMarginBps) / 10000;
  const fixedCost =
    input.unitCostCents + input.estimatedShippingCents + input.fixedChannelFeeCents;
  if (denominator <= 0.01) {
    return Math.max(100, fixedCost * 10);
  }

  let candidate = Math.max(1, Math.ceil(fixedCost / denominator));
  for (let i = 0; i < 10; i++) {
    const check = computeLiveVariantMargin({
      externalProductUid: 'check',
      retailPriceCents: candidate,
      unitCostCents: input.unitCostCents,
      estimatedShippingCents: input.estimatedShippingCents,
      channelFeeBps: input.channelFeeBps,
      fixedChannelFeeCents: input.fixedChannelFeeCents,
      targetMinMarginBps: input.targetMinMarginBps,
    });
    if (check.meetsFloor) return candidate;
    candidate += 1;
  }
  return candidate;
}

/**
 * Rounds cents up to the nearest psychological `.99` price point.
 */
export function roundUpToCharmPriceCents(cents: number): number {
  const safe = Math.max(99, Math.ceil(cents));
  const wholeDollars = Math.floor(safe / 100);
  const remainder = safe % 100;
  if (remainder <= 99 && wholeDollars * 100 + 99 >= safe) {
    return wholeDollars * 100 + 99;
  }
  return (wholeDollars + 1) * 100 + 99;
}

export function formatFriendlyErrorMessage(message: string): string {
  return message.replace(/(\d+)\s*bps/gi, (_m, numStr: string) => {
    const bps = Number(numStr);
    if (!Number.isFinite(bps)) return `${numStr} bps`;
    return `${(bps / 100).toFixed(1)}%`;
  });
}

export function slugifyFilename(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'mockup'
  );
}

import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  CatalogVariantPriceQuoteDto,
  OfferVariantSnapshotDto,
  TemplateVariantSnapshotDto,
} from '@cilqe/generated-types';

export type NonEmptyVariantSnapshots = [
  OfferVariantSnapshotDto,
  ...OfferVariantSnapshotDto[],
];

export function toNonEmptySnapshots(
  list: readonly OfferVariantSnapshotDto[],
): Result<NonEmptyVariantSnapshots> {
  if (list.length === 0) {
    return err(
      new DomainError(
        'LAST_VARIANT_REQUIRED',
        'At least one variant snapshot is required.',
      ),
    );
  }
  const [first, ...rest] = list;
  return ok([first!, ...rest]);
}

/** Normalize and validate OfferVariantSnapshotDto[] against a parent currency and non-empty invariant. */
export function normalizeVariantSnapshots(
  variants: readonly OfferVariantSnapshotDto[],
  expectedCurrency: string,
): Result<NonEmptyVariantSnapshots> {
  const normalizedCurrency = expectedCurrency.trim().toUpperCase();
  if (variants.length === 0) {
    return err(
      new DomainError(
        'LAST_VARIANT_REQUIRED',
        'At least one variant snapshot is required.',
      ),
    );
  }

  const seen = new Set<string>();
  const normalized: OfferVariantSnapshotDto[] = [];
  for (const v of variants) {
    const uid = v.externalProductUid.trim();
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);

    const variantCurrency = v.currency.trim().toUpperCase();
    if (variantCurrency !== normalizedCurrency) {
      return err(
        new DomainError(
          'MARKET_MISMATCH',
          `Variant ${uid} currency ${variantCurrency} does not match target currency ${normalizedCurrency}.`,
        ),
      );
    }
    if (!Number.isInteger(v.unitCostCents) || v.unitCostCents < 0) {
      return err(
        new DomainError(
          'INVALID_PRICE',
          `Variant ${uid} unitCostCents must be a non-negative integer.`,
        ),
      );
    }

    normalized.push({
      ...v,
      externalProductUid: uid,
      options: { ...v.options },
      dimensions: v.dimensions.map((d) => ({ ...d })),
      supportedCountries: [...v.supportedCountries],
      notSupportedCountries: [...v.notSupportedCountries],
      currency: variantCurrency,
    });
  }

  return toNonEmptySnapshots(normalized);
}

/** Retain only the specified variant UIDs while preserving at least one variant. */
export function pruneVariantSnapshots(
  current: readonly OfferVariantSnapshotDto[],
  keepVariantUids: readonly string[],
): Result<NonEmptyVariantSnapshots> {
  const uniqueKeep = [...new Set(keepVariantUids.map((u) => u.trim()).filter(Boolean))];
  if (uniqueKeep.length === 0) {
    return err(
      new DomainError(
        'LAST_VARIANT_REQUIRED',
        'Cannot remove all variants; at least one variant must remain.',
      ),
    );
  }

  const byUid = new Map(current.map((v) => [v.externalProductUid, v]));
  const next: OfferVariantSnapshotDto[] = [];
  for (const uid of uniqueKeep) {
    const found = byUid.get(uid);
    if (!found) {
      return err(
        new DomainError(
          'VARIANT_NOT_FOUND',
          `Variant ${uid} was not found on this snapshot.`,
        ),
      );
    }
    next.push(found);
  }

  return toNonEmptySnapshots(next);
}

/** Apply refreshed price quotes for a locked (country, currency) market to variant snapshots. */
export function applyPriceQuotesToSnapshots(
  current: NonEmptyVariantSnapshots,
  targetCountry: string,
  targetCurrency: string,
  quotes: readonly CatalogVariantPriceQuoteDto[],
): NonEmptyVariantSnapshots {
  const quoteByUid = new Map<string, CatalogVariantPriceQuoteDto>();
  for (const q of quotes) {
    if (
      q.country.trim().toUpperCase() === targetCountry &&
      q.currency.trim().toUpperCase() === targetCurrency
    ) {
      quoteByUid.set(q.externalProductUid.trim(), q);
    }
  }

  const mapped = current.map((variant) => {
    const quote = quoteByUid.get(variant.externalProductUid);
    if (!quote) return variant;
    return {
      ...variant,
      unitCostCents: quote.unitCostCents,
      currency: targetCurrency,
      priceFetchedAt: quote.priceFetchedAt,
    };
  });
  const [first, ...rest] = mapped;
  return [first!, ...rest];
}

export function normalizeMarketCode(country: string, currency: string): Result<{
  country: string;
  currency: string;
}> {
  const normCountry = country.trim().toUpperCase();
  const normCurrency = currency.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normCountry)) {
    return err(
      new DomainError('INVALID_COUNTRY', `Country must be a 2-letter ISO code: ${country}`),
    );
  }
  if (!/^[A-Z]{3}$/.test(normCurrency)) {
    return err(
      new DomainError('INVALID_CURRENCY', `Currency must be a 3-letter ISO code: ${currency}`),
    );
  }
  return ok({ country: normCountry, currency: normCurrency });
}

/** Normalize market-agnostic TemplateVariantSnapshotDto[] (allows empty array for DRAFT templates). */
export function normalizeTemplateVariantSnapshots(
  variants: readonly TemplateVariantSnapshotDto[],
): TemplateVariantSnapshotDto[] {
  const seen = new Set<string>();
  const normalized: TemplateVariantSnapshotDto[] = [];
  for (const v of variants) {
    const uid = v.externalProductUid.trim();
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    normalized.push({
      externalProductUid: uid,
      title: v.title.trim() || uid,
      options: { ...v.options },
      colorHex: v.colorHex ?? null,
      weightGrams: v.weightGrams ?? null,
      dimensions: v.dimensions.map((d) => ({ ...d })),
      supportedCountries: [...v.supportedCountries],
      notSupportedCountries: [...v.notSupportedCountries],
    });
  }
  return normalized;
}

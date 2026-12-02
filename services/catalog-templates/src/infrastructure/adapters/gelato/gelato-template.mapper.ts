import type { BlankCategory } from '@cilqe/generated-types';
import type {
  NormalizedMarketPrice,
  NormalizedProviderPrintArea,
  NormalizedProviderTemplate,
  NormalizedProviderVariant,
} from '@cilqe/temporal-contracts';
import { ProviderAdapterError } from '../../../domain/ports/provider-template.adapter.js';

export interface GelatoImagePlaceholderPayload {
  readonly name: string;
  readonly printArea?: string;
  readonly width: number;
  readonly height: number;
}

export interface GelatoVariantOptionPayload {
  readonly name: string;
  readonly value: string;
}

export interface GelatoTemplateVariantPayload {
  readonly id: string;
  readonly title: string;
  readonly productUid: string;
  readonly variantOptions?: readonly GelatoVariantOptionPayload[];
  readonly imagePlaceholders?: readonly GelatoImagePlaceholderPayload[];
}

export interface GelatoTemplateResponsePayload {
  readonly id: string;
  readonly templateName?: string;
  readonly title?: string;
  readonly previewUrl?: string | null;
  readonly variants?: readonly GelatoTemplateVariantPayload[];
}

export interface GelatoProductPriceEntryPayload {
  readonly productUid?: string;
  readonly country: string;
  readonly currency: string;
  readonly quantity: number;
  readonly price: number;
}

const MM_PER_INCH = 25.4;
const DEFAULT_MIN_DPI = 300;

export function inferBlankCategory(hints: readonly string[]): BlankCategory {
  const joined = hints.join(' ').toLowerCase();
  if (/\bmugs?\b|ceramic|porcelain|enamel|drinkware/.test(joined)) return 'mug';
  if (/t-?shirts?|\btees?\b|crewneck|v-?neck|\bpolo\b|tank-?tops?|long-?sleeves?/.test(joined)) {
    return 't-shirt';
  }
  if (/hoodies?|sweatshirts?/.test(joined)) return 'hoodie';
  if (/posters?|canvas|fine[-_\s]?art|framed/.test(joined)) return 'poster';
  if (/totes?|tote[-_\s]?bags?/.test(joined)) return 'tote';
  if (/phone[-_\s]?cases?|iphone|samsung/.test(joined)) return 'phone-case';
  if (/pillows?|cushions?/.test(joined)) return 'pillow';
  return 'uncategorized';
}

export function mapGelatoTemplateResponse(
  raw: GelatoTemplateResponsePayload,
): NormalizedProviderTemplate {
  const externalTemplateId = raw.id?.trim();
  if (!externalTemplateId) {
    throw new ProviderAdapterError(
      'INVALID_PROVIDER_PAYLOAD',
      'Gelato template response is missing template id.',
      false,
      422,
    );
  }

  const rawVariants = raw.variants ?? [];
  if (rawVariants.length === 0) {
    throw new ProviderAdapterError(
      'INVALID_PROVIDER_PAYLOAD',
      `Gelato template ${externalTemplateId} contains no variants.`,
      false,
      422,
    );
  }

  const name = (raw.title ?? raw.templateName ?? externalTemplateId).trim();
  const hints: string[] = [raw.templateName ?? '', raw.title ?? ''];
  const variants: NormalizedProviderVariant[] = [];

  for (const v of rawVariants) {
    if (!v.id?.trim() || !v.productUid?.trim()) {
      throw new ProviderAdapterError(
        'INVALID_PROVIDER_PAYLOAD',
        `Gelato template ${externalTemplateId} contains a variant missing id or productUid.`,
        false,
        422,
      );
    }

    const placeholders = v.imagePlaceholders ?? [];
    if (placeholders.length === 0) {
      throw new ProviderAdapterError(
        'INVALID_PROVIDER_PAYLOAD',
        `Gelato variant ${v.id} has zero imagePlaceholders.`,
        false,
        422,
      );
    }

    const printAreas: NormalizedProviderPrintArea[] = placeholders.map((ph) => {
      if (!ph.name?.trim() || !Number.isFinite(ph.width) || !Number.isFinite(ph.height) || ph.width <= 0 || ph.height <= 0) {
        throw new ProviderAdapterError(
          'INVALID_PROVIDER_PAYLOAD',
          `Gelato placeholder ${ph.name ?? '(unnamed)'} has invalid dimensions (${ph.width}x${ph.height} mm).`,
          false,
          422,
        );
      }
      const areaName = (ph.printArea?.trim() || ph.name.trim()).toLowerCase();
      return {
        placeholderName: ph.name.trim(),
        name: areaName,
        widthInches: Number((ph.width / MM_PER_INCH).toFixed(2)),
        heightInches: Number((ph.height / MM_PER_INCH).toFixed(2)),
        minDpi: DEFAULT_MIN_DPI,
        xOffsetPx: 0,
        yOffsetPx: 0,
        bleedMarginPx: 0,
        safeMarginPx: 0,
      };
    });

    const options: Record<string, string> = {};
    for (const opt of v.variantOptions ?? []) {
      if (opt.name?.trim() && opt.value?.trim()) {
        options[opt.name.trim().toLowerCase()] = opt.value.trim();
      }
    }

    hints.push(v.productUid, v.title);
    variants.push({
      externalVariantId: v.id.trim(),
      externalProductUid: v.productUid.trim(),
      title: v.title?.trim() || v.id.trim(),
      options,
      printAreas,
    });
  }

  return {
    provider: 'gelato',
    externalTemplateId,
    name,
    inferredCategory: inferBlankCategory(hints),
    previewUrl: typeof raw.previewUrl === 'string' && raw.previewUrl.trim().length > 0
      ? raw.previewUrl.trim()
      : null,
    variants,
  };
}

export function mapGelatoPricesResponse(
  externalProductUid: string,
  entries: readonly GelatoProductPriceEntryPayload[],
  expectedCountry: string,
  expectedCurrency: string,
): NormalizedMarketPrice {
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new ProviderAdapterError(
      'INVALID_PROVIDER_PRICE',
      `Gelato returned empty price list for product ${externalProductUid}.`,
      false,
      422,
    );
  }

  const normalizedCountry = expectedCountry.trim().toUpperCase();
  const normalizedCurrency = expectedCurrency.trim().toUpperCase();

  const sorted = [...entries].sort((a, b) => a.quantity - b.quantity);
  const chosen = sorted.find((e) => e.quantity === 1) ?? sorted[0];
  if (!chosen || !Number.isFinite(chosen.price) || chosen.price < 0) {
    throw new ProviderAdapterError(
      'INVALID_PROVIDER_PRICE',
      `Gelato price entry invalid for product ${externalProductUid}.`,
      false,
      422,
    );
  }

  const actualCurrency = chosen.currency.trim().toUpperCase();
  if (actualCurrency !== normalizedCurrency) {
    throw new ProviderAdapterError(
      'CURRENCY_MISMATCH',
      `Expected ${normalizedCurrency} for ${externalProductUid}, received ${actualCurrency}.`,
      false,
      422,
    );
  }

  return {
    externalProductUid,
    country: normalizedCountry,
    currency: normalizedCurrency,
    unitCostCents: Math.round(chosen.price * 100),
  };
}

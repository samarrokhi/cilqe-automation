import type { OfferVariantSnapshotDto } from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import { ProductBundle } from '../entities/product-bundle.js';
import { ProductOffer } from '../entities/product-offer.js';

function makeVariant(uid: string, cents = 1200, currency = 'EUR'): OfferVariantSnapshotDto {
  return {
    externalProductUid: uid,
    title: `Black / ${uid}`,
    options: { GarmentColor: 'black', GarmentSize: uid },
    colorHex: '#111111',
    weightGrams: 180,
    dimensions: [],
    supportedCountries: ['DE', 'US'],
    notSupportedCountries: [],
    unitCostCents: cents,
    currency,
    priceFetchedAt: '2026-12-03T00:00:00.000Z',
  };
}

describe('Merchandising Domain Aggregates', () => {
  it('enforces non-empty variants, currency match, pruning, and price refresh on ProductOffer', () => {
    const emptyRes = ProductOffer.create({
      title: 'Empty Offer',
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [],
      createdBy: 'op-1',
    });
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.error.code).toBe('LAST_VARIANT_REQUIRED');

    const mismatchRes = ProductOffer.create({
      title: 'Mismatch Offer',
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: {},
      variantAxes: [],
      variants: [makeVariant('sku-1', 1200, 'USD')],
      createdBy: 'op-1',
    });
    expect(mismatchRes.ok).toBe(false);
    if (!mismatchRes.ok) expect(mismatchRes.error.code).toBe('MARKET_MISMATCH');

    const created = ProductOffer.create({
      title: 'Spring Black Tee',
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'de',
      currency: 'eur',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [makeVariant('sku-1', 1100), makeVariant('sku-2', 1200)],
      createdBy: 'op-1',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const pruneEmpty = created.value.update({ variantUids: [] });
    expect(pruneEmpty.ok).toBe(false);
    if (!pruneEmpty.ok) expect(pruneEmpty.error.code).toBe('LAST_VARIANT_REQUIRED');

    const pruned = created.value.update({ title: 'Spring Tee v2', variantUids: ['sku-2'] });
    expect(pruned.ok).toBe(true);
    expect(created.value.variants).toHaveLength(1);
    expect(created.value.toDto().title).toBe('Spring Tee v2');

    const refreshed = created.value.refreshPrices({
      country: 'DE',
      currency: 'EUR',
      quotes: [
        {
          externalProductUid: 'sku-2',
          country: 'DE',
          currency: 'EUR',
          unitCostCents: 1350,
          priceFetchedAt: '2026-12-03T01:00:00.000Z',
        },
      ],
    });
    expect(refreshed.ok).toBe(true);
    expect(created.value.variants[0]?.unitCostCents).toBe(1350);
  });

  it('enforces market lock and allows multiple items from the same family in ProductBundle', () => {
    const bundleRes = ProductBundle.create({
      title: 'Couple Gift Box',
      country: 'DE',
      currency: 'EUR',
      createdBy: 'op-1',
    });
    expect(bundleRes.ok).toBe(true);
    if (!bundleRes.ok) return;
    const bundle = bundleRes.value;

    const item1 = bundle.addItem({
      label: 'His Tee — Dark',
      quantity: 1,
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [makeVariant('sku-dark-m', 1200)],
    });
    expect(item1.ok).toBe(true);

    // Same family added again with a different label and variant subset
    const item2 = bundle.addItem({
      label: 'Her Tee — Light',
      quantity: 2,
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [makeVariant('sku-light-s', 1150)],
    });
    expect(item2.ok).toBe(true);
    expect(bundle.items).toHaveLength(2);
    expect(bundle.items[0]?.id).not.toBe(bundle.items[1]?.id);

    // Market mismatch rejected
    const wrongMarket = bundle.addItem({
      label: 'US Mug',
      quantity: 1,
      provider: 'gelato',
      catalogUid: 'mugs',
      externalFamilyKey: 'mugs::123',
      country: 'US',
      currency: 'USD',
      familyName: 'Ceramic Mug',
      familyAttributes: {},
      variantAxes: [],
      variants: [makeVariant('mug-1', 500, 'USD')],
    });
    expect(wrongMarket.ok).toBe(false);
    if (!wrongMarket.ok) expect(wrongMarket.error.code).toBe('MARKET_MISMATCH');

    const badPrune = bundle.updateItem(bundle.items[0]!.id, { variantUids: [] });
    expect(badPrune.ok).toBe(false);
    if (!badPrune.ok) expect(badPrune.error.code).toBe('LAST_VARIANT_REQUIRED');

    const removed = bundle.removeItem(bundle.items[0]!.id);
    expect(removed.ok).toBe(true);
    expect(bundle.items).toHaveLength(1);
    expect(bundle.items[0]?.position).toBe(0);
  });
});

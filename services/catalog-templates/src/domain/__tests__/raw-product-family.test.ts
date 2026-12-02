import { describe, expect, it } from 'vitest';
import { RawProductFamily } from '../entities/raw-product-family.js';

describe('RawProductFamily Domain Aggregate', () => {
  it('computes base price summaries, merges variants without discontinuing siblings on mergeVariantsOnly, and detects no-op UNCHANGED', () => {
    const createdRes = RawProductFamily.createFromIngestion({
      provider: 'gelato',
      externalFamilyKey: 't-shirts::abc123',
      catalogUid: 't-shirts',
      name: 'Stanley Stella STTU200 · Organic Unisex Longsleeve Crew',
      category: 't-shirt',
      familyAttributes: {
        ApparelManufacturer: 'stanley-stella',
        ApparelManufacturerSKU: 'sttu200',
      },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [
        {
          externalProductUid: 'uid-black-xxs',
          status: 'ACTIVE',
          title: 'Black / XXS',
          options: { GarmentColor: 'black', GarmentSize: 'xxs' },
          colorHex: '#25282A',
          weightGrams: 232,
          dimensions: [{ key: 'Width', value: '401', measureUnit: 'mm' }],
          isPrintable: true,
          isStockable: false,
          supportedCountries: [],
          notSupportedCountries: ['RU'],
          prices: [{ country: 'DE', currency: 'EUR', unitCostCents: 2494 }],
        },
        {
          externalProductUid: 'uid-black-m',
          status: 'ACTIVE',
          title: 'Black / M',
          options: { GarmentColor: 'black', GarmentSize: 'm' },
          colorHex: '#25282A',
          weightGrams: 255,
          dimensions: [{ key: 'Width', value: '515', measureUnit: 'mm' }],
          isPrintable: true,
          isStockable: false,
          supportedCountries: [],
          notSupportedCountries: ['RU'],
          prices: [],
        },
      ],
    });

    expect(createdRes.ok).toBe(true);
    if (!createdRes.ok) return;
    const family = createdRes.value;
    const dto = family.toDto();
    expect(dto.status).toBe('IMPORTED');
    expect(dto.version).toBe(1);
    expect(dto.basePriceSummaries).toEqual([
      {
        country: 'DE',
        currency: 'EUR',
        minUnitCostCents: 2494,
        maxUnitCostCents: 2494,
        pricedVariantCount: 1,
        totalVariantCount: 2,
      },
    ]);

    // Merge a single product_uids update (should preserve uid-black-m as ACTIVE)
    const mergeSingle = family.mergeIngestion({
      provider: 'gelato',
      externalFamilyKey: 't-shirts::abc123',
      catalogUid: 't-shirts',
      name: 'Stanley Stella STTU200 · Organic Unisex Longsleeve Crew',
      category: 't-shirt',
      familyAttributes: {
        ApparelManufacturer: 'stanley-stella',
        ApparelManufacturerSKU: 'sttu200',
      },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      mergeVariantsOnly: true,
      variants: [
        {
          externalProductUid: 'uid-white-l',
          status: 'ACTIVE',
          title: 'White / L',
          options: { GarmentColor: 'white', GarmentSize: 'l' },
          colorHex: '#FFFFFF',
          weightGrams: 265,
          dimensions: [{ key: 'Width', value: '540', measureUnit: 'mm' }],
          isPrintable: true,
          isStockable: false,
          supportedCountries: [],
          notSupportedCountries: ['RU'],
          prices: [{ country: 'DE', currency: 'EUR', unitCostCents: 2390 }],
        },
      ],
    });
    expect(mergeSingle.ok).toBe(true);
    if (!mergeSingle.ok) return;
    expect(mergeSingle.value.outcome).toBe('UPDATED');
    expect(mergeSingle.value.family.version).toBe(2);
    expect(mergeSingle.value.family.variants).toHaveLength(3);
    expect(
      mergeSingle.value.family.variants.find((v) => v.externalProductUid === 'uid-black-m')
        ?.status,
    ).toBe('ACTIVE');

    const enriched = mergeSingle.value.family.applyPrices({
      'uid-black-m': { country: 'DE', currency: 'EUR', unitCostCents: 2494 },
      'uid-black-xxs': { country: 'US', currency: 'USD', unitCostCents: 2650 },
    });
    expect(enriched.ok).toBe(true);
    if (!enriched.ok) return;
    expect(enriched.value.outcome).toBe('UPDATED');
    expect(enriched.value.family.toDto().basePriceSummaries).toEqual([
      {
        country: 'DE',
        currency: 'EUR',
        minUnitCostCents: 2390,
        maxUnitCostCents: 2494,
        pricedVariantCount: 3,
        totalVariantCount: 3,
      },
      {
        country: 'US',
        currency: 'USD',
        minUnitCostCents: 2650,
        maxUnitCostCents: 2650,
        pricedVariantCount: 1,
        totalVariantCount: 3,
      },
    ]);

    // Re-applying identical prices is UNCHANGED
    const noop = enriched.value.family.applyPrices({
      'uid-black-xxs': { country: 'US', currency: 'USD', unitCostCents: 2650 },
    });
    expect(noop.ok).toBe(true);
    if (!noop.ok) return;
    expect(noop.value.outcome).toBe('UNCHANGED');
  });

  it('requires admin role to ARCHIVE a raw product family', () => {
    const res = RawProductFamily.createFromIngestion({
      provider: 'gelato',
      externalFamilyKey: 'mugs::123',
      catalogUid: 'mugs',
      name: 'Mugs · 11oz',
      category: 'mug',
      familyAttributes: { ColorType: '4-0' },
      variantAxes: ['MugSize'],
      variants: [
        {
          externalProductUid: 'mug-11oz',
          status: 'ACTIVE',
          title: '11 OZ',
          options: { MugSize: '11-oz' },
          colorHex: null,
          weightGrams: 346,
          dimensions: [],
          isPrintable: true,
          isStockable: null,
          supportedCountries: ['US'],
          notSupportedCountries: [],
        },
      ],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const nonAdminArchive = res.value.updateByOperator({
      status: 'ARCHIVED',
      isAdmin: false,
    });
    expect(nonAdminArchive.ok).toBe(false);
    if (!nonAdminArchive.ok) {
      expect(nonAdminArchive.error.code).toBe('FORBIDDEN_ARCHIVE');
    }

    const shortlisted = res.value.updateByOperator({
      status: 'SHORTLISTED',
      variantSelections: [{ externalProductUid: 'mug-11oz', isSelectedForOffers: false }],
      isAdmin: false,
    });
    expect(shortlisted.ok).toBe(true);
    if (shortlisted.ok) {
      expect(shortlisted.value.status).toBe('SHORTLISTED');
      expect(shortlisted.value.variants[0]?.isSelectedForOffers).toBe(false);
    }

    const unknownVariant = res.value.updateByOperator({
      variantSelections: [{ externalProductUid: 'does-not-exist', isSelectedForOffers: false }],
      isAdmin: false,
    });
    expect(unknownVariant.ok).toBe(false);
    if (!unknownVariant.ok) {
      expect(unknownVariant.error.code).toBe('VARIANT_NOT_FOUND');
    }
  });
});

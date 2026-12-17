import { describe, expect, it } from 'vitest';
import {
  buildSupplierSpecInquiryText,
  extractManufacturerMeta,
  formatMatchConfidenceBadge,
  formatPublishingEligibilityBadge,
} from '../../apps/dashboard/src/lib/print-spec-ui-helpers.js';

describe('Dashboard Print-Spec UI Helpers (Spec 011)', () => {
  it('extracts normalized manufacturer & SKU while stripping Gelato sentinel values', () => {
    expect(
      extractManufacturerMeta(
        {
          ApparelManufacturer: '  Bella+Canvas ',
          ApparelManufacturerSKU: ' 3001 ',
        },
        null,
      ),
    ).toEqual({
      manufacturer: 'Bella+Canvas',
      manufacturerSku: '3001',
    });

    expect(
      extractManufacturerMeta(
        {
          ApparelManufacturer: 'none',
          ApparelManufacturerSKU: '-1',
        },
        'N/A',
      ),
    ).toEqual({
      manufacturer: null,
      manufacturerSku: null,
    });
  });

  it('builds supplier print-spec inquiry email text with productUid and missing placements', () => {
    const text = buildSupplierSpecInquiryText({
      provider: 'gelato',
      familyName: '11oz Ceramic Mug',
      catalogUid: 'mugs',
      productUid: 'mug_product_msz_11-oz_mco_white',
      manufacturer: 'ORCA',
      manufacturerSku: 'ORCA-11OZ',
      missingPlacements: ['default'],
    });

    expect(text).toContain('11oz Ceramic Mug');
    expect(text).toContain('mug_product_msz_11-oz_mco_white');
    expect(text).toContain('ORCA / ORCA-11OZ');
    expect(text).toContain('Front / Primary (default)');
    expect(text).toContain('300 DPI');
  });

  it('formats publishing eligibility and suggestion match confidence badges', () => {
    expect(formatPublishingEligibilityBadge('LIVE_READY').label).toBe('Live Ready');
    expect(formatPublishingEligibilityBadge('SAMPLE_ONLY').label).toBe('Sample Only');
    expect(formatPublishingEligibilityBadge('BLOCKED').label).toBe('Blocked · Unverified');

    expect(formatMatchConfidenceBadge('EXACT_MANUFACTURER_SKU').label).toBe('Exact SKU Match');
    expect(formatMatchConfidenceBadge('SAME_FAMILY').label).toBe('Same Family');
    expect(formatMatchConfidenceBadge('EQUIVALENT_CATEGORY_DIMENSIONS').label).toBe(
      'Equivalent Dimensions',
    );
  });
});

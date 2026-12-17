import { describe, expect, it } from 'vitest';
import {
  classifyPrintSpecRiskTier,
  combinePublishingEligibility,
  derivePrintSpecProvenance,
  evaluatePublishingEligibility,
  evaluateUnverifiedSafeMarginPx,
  getAnatomicalPlacementGuidance,
  isVerifiedPrintSpecProvenance,
  normalizeBlankManufacturerToken,
  validateNormalizedPrintRegion,
  validatePrintZoneVisualCalibration,
} from '../print-spec-policy.js';

describe('print-spec-policy', () => {
  it('classifies TIER_1_PLATEN, TIER_2_GEOMETRY (including embroidery), and TIER_3_STRUCTURAL', () => {
    expect(
      classifyPrintSpecRiskTier({
        category: 't-shirt',
        familyName: 'Unisex Crewneck Tee',
        familyAttributes: { GarmentPrint: '4-4' },
      }),
    ).toBe('TIER_1_PLATEN');

    expect(
      classifyPrintSpecRiskTier({
        category: 'poster',
        familyName: 'Matte Fine Art Poster',
      }),
    ).toBe('TIER_1_PLATEN');

    expect(classifyPrintSpecRiskTier({ category: 'mug', familyName: '11oz Ceramic Mug' })).toBe(
      'TIER_2_GEOMETRY',
    );
    expect(classifyPrintSpecRiskTier({ category: 'phone-case' })).toBe('TIER_2_GEOMETRY');
    expect(
      classifyPrintSpecRiskTier({
        category: 't-shirt',
        familyName: 'Embroidered Polo',
        familyAttributes: { GarmentPrint: 'chstl_emb' },
      }),
    ).toBe('TIER_2_GEOMETRY');

    expect(
      classifyPrintSpecRiskTier({
        category: 't-shirt',
        familyName: 'All-Over Print Cut & Sew Tee',
      }),
    ).toBe('TIER_3_STRUCTURAL');
    expect(
      classifyPrintSpecRiskTier({
        category: 'poster',
        familyName: 'Hardcover Photobook 8x8',
      }),
    ).toBe('TIER_3_STRUCTURAL');
    expect(
      classifyPrintSpecRiskTier({
        category: 'uncategorized',
        catalogUid: 'die-cut-mailer-box',
      }),
    ).toBe('TIER_3_STRUCTURAL');
  });

  it('derives print-spec provenance with strict precedence', () => {
    expect(
      derivePrintSpecProvenance({
        explicitProvenance: 'SAMPLE_VERIFIED',
        printSpecIds: [],
        hasVisualCalibration: true,
      }),
    ).toBe('SAMPLE_VERIFIED');

    expect(
      derivePrintSpecProvenance({
        explicitProvenance: 'MANUFACTURER_SKU_INHERITED',
        printSpecIds: ['spec-1'],
      }),
    ).toBe('MANUFACTURER_SKU_INHERITED');

    expect(
      derivePrintSpecProvenance({
        printSpecIds: ['spec-1'],
        hasVisualCalibration: true,
      }),
    ).toBe('SUPPLIER_GUIDE');

    expect(
      derivePrintSpecProvenance({
        legacyPrintSpecId: 'spec-legacy',
      }),
    ).toBe('SUPPLIER_GUIDE');

    expect(
      derivePrintSpecProvenance({
        hasVisualCalibration: true,
        matchesDynamicProfile: true,
      }),
    ).toBe('VISUAL_CALIBRATED');

    expect(
      derivePrintSpecProvenance({
        matchesDynamicProfile: true,
        matchesCategoryFallback: true,
      }),
    ).toBe('DYNAMIC_DIMENSIONS');

    expect(
      derivePrintSpecProvenance({
        matchesCategoryFallback: true,
      }),
    ).toBe('CATEGORY_FALLBACK');

    expect(derivePrintSpecProvenance({})).toBe('MANUAL_ESTIMATE');
  });

  it('identifies verified provenance accurately', () => {
    expect(isVerifiedPrintSpecProvenance('SUPPLIER_GUIDE')).toBe(true);
    expect(isVerifiedPrintSpecProvenance('SAMPLE_VERIFIED')).toBe(true);
    expect(isVerifiedPrintSpecProvenance('MANUFACTURER_SKU_INHERITED')).toBe(false);
    expect(isVerifiedPrintSpecProvenance('VISUAL_CALIBRATED')).toBe(false);
    expect(isVerifiedPrintSpecProvenance('MANUAL_ESTIMATE')).toBe(false);
    expect(isVerifiedPrintSpecProvenance(null)).toBe(false);
  });

  it('validates normalized print regions and exclusion zones strictly', () => {
    expect(
      validateNormalizedPrintRegion({
        xNorm: 0.25,
        yNorm: 0.2,
        widthNorm: 0.5,
        heightNorm: 0.6,
        rotationDeg: 0,
        anchorMode: 'TOP_CENTER',
      }),
    ).toEqual({ ok: true });

    expect(
      validateNormalizedPrintRegion({
        xNorm: 0.8,
        yNorm: 0.2,
        widthNorm: 0.4,
        heightNorm: 0.3,
        anchorMode: 'CENTER',
      }).ok,
    ).toBe(false);

    expect(
      validateNormalizedPrintRegion({
        xNorm: -0.1,
        yNorm: 0.2,
        widthNorm: 0.5,
        heightNorm: 0.3,
        anchorMode: 'CENTER',
      }).ok,
    ).toBe(false);

    expect(
      validateNormalizedPrintRegion({
        xNorm: Number.NaN,
        yNorm: 0.2,
        widthNorm: 0.5,
        heightNorm: 0.3,
        anchorMode: 'CENTER',
      }).ok,
    ).toBe(false);

    expect(
      validateNormalizedPrintRegion({
        xNorm: 0.2,
        yNorm: 0.2,
        widthNorm: 0.5,
        heightNorm: 0.3,
        rotationDeg: 60,
        anchorMode: 'CENTER',
      }).ok,
    ).toBe(false);

    expect(
      validatePrintZoneVisualCalibration({
        referencePhotoId: 'photo-1',
        region: {
          xNorm: 0.2,
          yNorm: 0.2,
          widthNorm: 0.5,
          heightNorm: 0.5,
          anchorMode: 'TOP_CENTER',
        },
        exclusionZones: [
          { kind: 'COLLAR', xNorm: 0.3, yNorm: 0.05, widthNorm: 0.4, heightNorm: 0.1 },
          { kind: 'POCKET', xNorm: 0.3, yNorm: 0.72, widthNorm: 0.4, heightNorm: 0.2 },
        ],
        updatedAt: '2026-12-17T00:00:00.000Z',
      }),
    ).toEqual({ ok: true });

    expect(
      validatePrintZoneVisualCalibration({
        referencePhotoId: '  ',
        region: {
          xNorm: 0.2,
          yNorm: 0.2,
          widthNorm: 0.5,
          heightNorm: 0.5,
          anchorMode: 'TOP_CENTER',
        },
        updatedAt: '2026-12-17T00:00:00.000Z',
      }).ok,
    ).toBe(false);

    expect(
      validatePrintZoneVisualCalibration({
        referencePhotoId: 'photo-1',
        region: {
          xNorm: 0.2,
          yNorm: 0.2,
          widthNorm: 0.5,
          heightNorm: 0.5,
          anchorMode: 'TOP_CENTER',
        },
        exclusionZones: [
          { kind: 'CAMERA_CUTOUT', xNorm: 0.9, yNorm: 0.1, widthNorm: 0.2, heightNorm: 0.2 },
        ],
        updatedAt: '2026-12-17T00:00:00.000Z',
      }).ok,
    ).toBe(false);
  });

  it('expands safe-margin by 1.5x (clamped <= 20% shortest edge) only for unverified provenance', () => {
    expect(
      evaluateUnverifiedSafeMarginPx({
        baseSafeMarginPx: 150,
        widthInches: 12,
        heightInches: 16,
        minDpi: 300,
        provenance: 'SUPPLIER_GUIDE',
      }),
    ).toEqual({
      effectiveSafeMarginPx: 150,
      unverifiedSafeMarginApplied: false,
    });

    expect(
      evaluateUnverifiedSafeMarginPx({
        baseSafeMarginPx: 150,
        widthInches: 12,
        heightInches: 16,
        minDpi: 300,
        provenance: 'MANUAL_ESTIMATE',
      }),
    ).toEqual({
      effectiveSafeMarginPx: 225,
      unverifiedSafeMarginApplied: true,
    });

    // Small 3x3 in @ 300 DPI = 900x900 px -> 20% cap = 180 px
    expect(
      evaluateUnverifiedSafeMarginPx({
        baseSafeMarginPx: 150,
        widthInches: 3,
        heightInches: 3,
        minDpi: 300,
        provenance: 'CATEGORY_FALLBACK',
      }),
    ).toEqual({
      effectiveSafeMarginPx: 180,
      unverifiedSafeMarginApplied: true,
    });
  });

  it('provides deterministic anatomical guidance per category and placement', () => {
    const shirtFront = getAnatomicalPlacementGuidance('t-shirt', 'default', 'TOP_CENTER');
    expect(shirtFront).toContain('collar');
    expect(shirtFront).toContain('TOP_CENTER');

    const hoodieFront = getAnatomicalPlacementGuidance('hoodie', 'default');
    expect(hoodieFront).toContain('kangaroo pocket');

    const mug = getAnatomicalPlacementGuidance('mug', 'default', 'FULL_WRAP');
    expect(mug).toContain('handle');
    expect(mug).toContain('FULL_WRAP');
  });

  it('normalizes blank manufacturer tokens and strips Gelato sentinels', () => {
    expect(normalizeBlankManufacturerToken('none')).toBeNull();
    expect(normalizeBlankManufacturerToken('NONE')).toBeNull();
    expect(normalizeBlankManufacturerToken('  N/A ')).toBeNull();
    expect(normalizeBlankManufacturerToken('na')).toBeNull();
    expect(normalizeBlankManufacturerToken('-1')).toBeNull();
    expect(normalizeBlankManufacturerToken('unknown')).toBeNull();
    expect(normalizeBlankManufacturerToken('  ')).toBeNull();
    expect(normalizeBlankManufacturerToken(null)).toBeNull();
    expect(normalizeBlankManufacturerToken(undefined)).toBeNull();
    expect(normalizeBlankManufacturerToken('  Bella+Canvas  ')).toBe('bella+canvas');
    expect(normalizeBlankManufacturerToken(' Comfort   Colors ')).toBe('comfort colors');
    expect(normalizeBlankManufacturerToken(' 3001 ')).toBe('3001');
  });

  it('combines publishing eligibility using BLOCKED > SAMPLE_ONLY > LIVE_READY precedence', () => {
    expect(combinePublishingEligibility([])).toBe('LIVE_READY');
    expect(combinePublishingEligibility(['LIVE_READY'])).toBe('LIVE_READY');
    expect(combinePublishingEligibility(['LIVE_READY', 'SAMPLE_ONLY'])).toBe('SAMPLE_ONLY');
    expect(combinePublishingEligibility(['SAMPLE_ONLY', 'BLOCKED', 'LIVE_READY'])).toBe('BLOCKED');
  });

  it('evaluates risk-tiered publishing eligibility across all tiers, provenances, and overrides', () => {
    expect(evaluatePublishingEligibility({ zones: [] })).toEqual({
      publishingEligibility: 'LIVE_READY',
      unverifiedPrintSpecWarnings: [],
    });

    // TIER_1_PLATEN
    const tier1Unverified = evaluatePublishingEligibility({
      zones: [{ placement: 'default', riskTier: 'TIER_1_PLATEN', specProvenance: 'MANUAL_ESTIMATE' }],
    });
    expect(tier1Unverified.publishingEligibility).toBe('LIVE_READY');
    expect(tier1Unverified.unverifiedPrintSpecWarnings).toHaveLength(1);
    expect(tier1Unverified.unverifiedPrintSpecWarnings[0]).toContain('1.5x');

    expect(
      evaluatePublishingEligibility({
        zones: [{ placement: 'default', riskTier: 'TIER_1_PLATEN', specProvenance: 'SUPPLIER_GUIDE' }],
      }),
    ).toEqual({ publishingEligibility: 'LIVE_READY', unverifiedPrintSpecWarnings: [] });

    // TIER_2_GEOMETRY
    const tier2Unverified = evaluatePublishingEligibility({
      zones: [{ placement: 'default', riskTier: 'TIER_2_GEOMETRY', specProvenance: 'CATEGORY_FALLBACK' }],
    });
    expect(tier2Unverified.publishingEligibility).toBe('SAMPLE_ONLY');
    expect(tier2Unverified.unverifiedPrintSpecWarnings[0]).toContain('SAMPLE_ONLY');

    const tier2Inherited = evaluatePublishingEligibility({
      zones: [
        {
          placement: 'default',
          riskTier: 'TIER_2_GEOMETRY',
          specProvenance: 'MANUFACTURER_SKU_INHERITED',
        },
      ],
    });
    expect(tier2Inherited.publishingEligibility).toBe('LIVE_READY');
    expect(tier2Inherited.unverifiedPrintSpecWarnings).toHaveLength(1);
    expect(tier2Inherited.unverifiedPrintSpecWarnings[0]).toContain('MANUFACTURER_SKU_INHERITED');

    expect(
      evaluatePublishingEligibility({
        zones: [{ placement: 'default', riskTier: 'TIER_2_GEOMETRY', specProvenance: 'SAMPLE_VERIFIED' }],
      }),
    ).toEqual({ publishingEligibility: 'LIVE_READY', unverifiedPrintSpecWarnings: [] });

    const tier2Overridden = evaluatePublishingEligibility({
      zones: [{ placement: 'default', riskTier: 'TIER_2_GEOMETRY', specProvenance: 'MANUAL_ESTIMATE' }],
      adminSpecOverride: {
        reason: 'Verified against in-house fixture template.',
        approvedBy: 'admin-1',
        approvedAt: '2026-12-17T00:00:00.000Z',
        riskTier: 'TIER_2_GEOMETRY',
      },
    });
    expect(tier2Overridden.publishingEligibility).toBe('LIVE_READY');
    expect(tier2Overridden.unverifiedPrintSpecWarnings[0]).toContain('admin-1');

    const tier2BlankReasonOverride = evaluatePublishingEligibility({
      zones: [{ placement: 'default', riskTier: 'TIER_2_GEOMETRY', specProvenance: 'MANUAL_ESTIMATE' }],
      adminSpecOverride: {
        reason: '   ',
        approvedBy: 'admin-1',
        approvedAt: '2026-12-17T00:00:00.000Z',
        riskTier: 'TIER_2_GEOMETRY',
      },
    });
    expect(tier2BlankReasonOverride.publishingEligibility).toBe('SAMPLE_ONLY');

    // TIER_3_STRUCTURAL
    expect(
      evaluatePublishingEligibility({
        zones: [
          {
            placement: 'default',
            riskTier: 'TIER_3_STRUCTURAL',
            specProvenance: 'MANUFACTURER_SKU_INHERITED',
          },
        ],
      }).publishingEligibility,
    ).toBe('BLOCKED');

    // AdminSpecOverride MUST NEVER bypass TIER_3_STRUCTURAL
    expect(
      evaluatePublishingEligibility({
        zones: [{ placement: 'default', riskTier: 'TIER_3_STRUCTURAL', specProvenance: 'MANUAL_ESTIMATE' }],
        adminSpecOverride: {
          reason: 'Should never unlock structural AOP',
          approvedBy: 'admin-1',
          approvedAt: '2026-12-17T00:00:00.000Z',
          riskTier: 'TIER_2_GEOMETRY',
        },
      }).publishingEligibility,
    ).toBe('BLOCKED');

    expect(
      evaluatePublishingEligibility({
        zones: [{ placement: 'default', riskTier: 'TIER_3_STRUCTURAL', specProvenance: 'SAMPLE_VERIFIED' }],
      }),
    ).toEqual({ publishingEligibility: 'LIVE_READY', unverifiedPrintSpecWarnings: [] });

    // Multi-zone aggregation
    expect(
      evaluatePublishingEligibility({
        zones: [
          { placement: 'default', riskTier: 'TIER_1_PLATEN', specProvenance: 'MANUAL_ESTIMATE' },
          { placement: 'back', riskTier: 'TIER_2_GEOMETRY', specProvenance: 'MANUAL_ESTIMATE' },
        ],
      }).publishingEligibility,
    ).toBe('SAMPLE_ONLY');

    expect(
      evaluatePublishingEligibility({
        zones: [
          { placement: 'default', riskTier: 'TIER_2_GEOMETRY', specProvenance: 'MANUAL_ESTIMATE' },
          { placement: 'back', riskTier: 'TIER_3_STRUCTURAL', specProvenance: 'MANUAL_ESTIMATE' },
        ],
      }).publishingEligibility,
    ).toBe('BLOCKED');
  });
});

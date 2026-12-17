import type {
  AdminSpecOverrideDto,
  BlankCategory,
  PrintAnchorMode,
  PrintPlacement,
  PrintSpecProvenance,
  PrintSpecRiskTier,
  PrintZoneVisualCalibrationDto,
  PublishingEligibility,
} from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import {
  classifyPrintSpecRiskTierClient,
  combinePublishingEligibilityClient,
  derivePrintSpecProvenanceClient,
  evaluatePublishingEligibilityClient,
  evaluateUnverifiedSafeMarginPxClient,
  getAnatomicalPlacementGuidanceClient,
  isVerifiedPrintSpecProvenanceClient,
  normalizeBlankManufacturerTokenClient,
  validateNormalizedPrintRegionClient,
  validatePrintZoneVisualCalibrationClient,
} from '../../apps/dashboard/src/lib/print-spec-policy-client.js';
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
} from '../../packages/domain-primitives/src/print-spec-policy.js';

describe('Dashboard <-> Backend Print-Spec Policy Parity', () => {
  const riskCases: ReadonlyArray<{
    readonly label: string;
    readonly category: BlankCategory;
    readonly familyName?: string | null;
    readonly catalogUid?: string | null;
    readonly printPlacementLabel?: string | null;
    readonly familyAttributes?: Readonly<Record<string, string>> | null;
  }> = [
    { label: 'standard tee', category: 't-shirt', familyName: 'Bella+Canvas 3001' },
    { label: 'hoodie', category: 'hoodie', familyName: 'Pullover Fleece Hoodie' },
    { label: 'tote', category: 'tote', familyName: 'Canvas Tote' },
    { label: 'poster', category: 'poster', familyName: 'Fine Art Poster' },
    { label: 'mug', category: 'mug', familyName: '11oz Ceramic Mug' },
    { label: 'phone-case', category: 'phone-case', familyName: 'Snap Phone Case' },
    { label: 'pillow', category: 'pillow', familyName: 'Square Throw Pillow' },
    { label: 'uncategorized', category: 'uncategorized', familyName: 'Mystery Item' },
    {
      label: 'embroidered polo',
      category: 't-shirt',
      familyName: 'Classic Polo',
      familyAttributes: { GarmentPrint: 'chstl_emb' },
    },
    { label: 'aop tee', category: 't-shirt', familyName: 'All-Over Print Cut & Sew Tee' },
    { label: 'photobook', category: 'poster', familyName: 'Hardcover Photobook' },
    { label: 'die-cut box', category: 'uncategorized', catalogUid: 'die-cut-packaging-box' },
  ];

  for (const c of riskCases) {
    it(`matches risk tier identically for "${c.label}"`, () => {
      expect(classifyPrintSpecRiskTierClient(c)).toEqual(classifyPrintSpecRiskTier(c));
    });
  }

  const provenanceCases: ReadonlyArray<{
    readonly explicitProvenance?: PrintSpecProvenance | null;
    readonly printSpecIds?: readonly string[] | null;
    readonly legacyPrintSpecId?: string | null;
    readonly hasVisualCalibration?: boolean;
    readonly matchesDynamicProfile?: boolean;
    readonly matchesCategoryFallback?: boolean;
  }> = [
    { explicitProvenance: 'SAMPLE_VERIFIED', hasVisualCalibration: true },
    { explicitProvenance: 'MANUFACTURER_SKU_INHERITED', printSpecIds: ['spec-1'] },
    { printSpecIds: ['spec-1'], hasVisualCalibration: true },
    { legacyPrintSpecId: 'spec-legacy' },
    { hasVisualCalibration: true, matchesDynamicProfile: true },
    { matchesDynamicProfile: true, matchesCategoryFallback: true },
    { matchesCategoryFallback: true },
    {},
  ];

  it('matches provenance derivation and verification identically', () => {
    for (const c of provenanceCases) {
      const backend = derivePrintSpecProvenance(c);
      const frontend = derivePrintSpecProvenanceClient(c);
      expect(frontend).toEqual(backend);
      expect(isVerifiedPrintSpecProvenanceClient(frontend)).toEqual(
        isVerifiedPrintSpecProvenance(backend),
      );
    }
  });

  it('matches visual calibration & safe-margin validation identically', () => {
    const calibrations: PrintZoneVisualCalibrationDto[] = [
      {
        referencePhotoId: 'photo-1',
        region: {
          xNorm: 0.25,
          yNorm: 0.2,
          widthNorm: 0.5,
          heightNorm: 0.55,
          rotationDeg: 0,
          anchorMode: 'TOP_CENTER',
        },
        exclusionZones: [
          { kind: 'COLLAR', xNorm: 0.3, yNorm: 0.05, widthNorm: 0.4, heightNorm: 0.1 },
        ],
        updatedAt: '2026-12-17T00:00:00.000Z',
      },
      {
        referencePhotoId: 'photo-1',
        region: {
          xNorm: 0.8,
          yNorm: 0.2,
          widthNorm: 0.4,
          heightNorm: 0.3,
          anchorMode: 'CENTER',
        },
        updatedAt: '2026-12-17T00:00:00.000Z',
      },
      {
        referencePhotoId: '',
        region: {
          xNorm: 0.2,
          yNorm: 0.2,
          widthNorm: 0.4,
          heightNorm: 0.3,
          rotationDeg: 50,
          anchorMode: 'CENTER',
        },
        updatedAt: '2026-12-17T00:00:00.000Z',
      },
    ];

    for (const cal of calibrations) {
      expect(validateNormalizedPrintRegionClient(cal.region)).toEqual(
        validateNormalizedPrintRegion(cal.region),
      );
      expect(validatePrintZoneVisualCalibrationClient(cal)).toEqual(
        validatePrintZoneVisualCalibration(cal),
      );
    }

    const marginInputs = [
      {
        baseSafeMarginPx: 150,
        widthInches: 12,
        heightInches: 16,
        minDpi: 300,
        provenance: 'SUPPLIER_GUIDE' as const,
      },
      {
        baseSafeMarginPx: 150,
        widthInches: 12,
        heightInches: 16,
        minDpi: 300,
        provenance: 'MANUAL_ESTIMATE' as const,
      },
      {
        baseSafeMarginPx: 150,
        widthInches: 3,
        heightInches: 3,
        minDpi: 300,
        provenance: 'CATEGORY_FALLBACK' as const,
      },
    ];
    for (const m of marginInputs) {
      expect(evaluateUnverifiedSafeMarginPxClient(m)).toEqual(evaluateUnverifiedSafeMarginPx(m));
    }
  });

  it('matches anatomical placement guidance identically across categories, placements, and anchors', () => {
    const categories: BlankCategory[] = [
      't-shirt',
      'hoodie',
      'mug',
      'poster',
      'tote',
      'phone-case',
      'pillow',
      'uncategorized',
    ];
    const placements: PrintPlacement[] = [
      'default',
      'back',
      'sleeve_left',
      'sleeve_right',
      'neck_outer',
      'neck_inner',
    ];
    const anchors: Array<PrintAnchorMode | undefined> = [
      undefined,
      'TOP_CENTER',
      'CENTER',
      'BOTTOM_CENTER',
      'FULL_WRAP',
    ];

    for (const cat of categories) {
      for (const pl of placements) {
        for (const anchor of anchors) {
          expect(getAnatomicalPlacementGuidanceClient(cat, pl, anchor)).toEqual(
            getAnatomicalPlacementGuidance(cat, pl, anchor),
          );
        }
      }
    }
  });

  it('matches manufacturer sentinel normalization identically', () => {
    const tokens: Array<string | null | undefined> = [
      undefined,
      null,
      '',
      '  ',
      'none',
      'NONE',
      'unknown',
      'N/A',
      'na',
      '-1',
      'null',
      '  Bella+Canvas  ',
      'Comfort   Colors',
      '3001',
    ];
    for (const token of tokens) {
      expect(normalizeBlankManufacturerTokenClient(token)).toEqual(
        normalizeBlankManufacturerToken(token),
      );
    }
  });

  it('matches publishing eligibility combination and evaluation identically', () => {
    const combos: PublishingEligibility[][] = [
      [],
      ['LIVE_READY'],
      ['LIVE_READY', 'SAMPLE_ONLY'],
      ['SAMPLE_ONLY', 'BLOCKED'],
      ['LIVE_READY', 'BLOCKED'],
    ];
    for (const combo of combos) {
      expect(combinePublishingEligibilityClient(combo)).toEqual(
        combinePublishingEligibility(combo),
      );
    }

    const tiers: PrintSpecRiskTier[] = ['TIER_1_PLATEN', 'TIER_2_GEOMETRY', 'TIER_3_STRUCTURAL'];
    const provenances: PrintSpecProvenance[] = [
      'SUPPLIER_GUIDE',
      'SAMPLE_VERIFIED',
      'MANUFACTURER_SKU_INHERITED',
      'DYNAMIC_DIMENSIONS',
      'VISUAL_CALIBRATED',
      'MANUAL_ESTIMATE',
      'CATEGORY_FALLBACK',
    ];
    const overrides: Array<AdminSpecOverrideDto | null> = [
      null,
      {
        reason: 'Operator verified physical sample against jig.',
        approvedBy: 'admin-1',
        approvedAt: '2026-12-17T00:00:00.000Z',
        riskTier: 'TIER_2_GEOMETRY',
      },
      {
        reason: '   ',
        approvedBy: 'admin-1',
        approvedAt: '2026-12-17T00:00:00.000Z',
        riskTier: 'TIER_2_GEOMETRY',
      },
    ];

    for (const riskTier of tiers) {
      for (const specProvenance of provenances) {
        for (const adminSpecOverride of overrides) {
          const input = {
            zones: [{ placement: 'default' as const, riskTier, specProvenance }],
            adminSpecOverride,
          };
          expect(evaluatePublishingEligibilityClient(input)).toEqual(
            evaluatePublishingEligibility(input),
          );
        }
      }
    }

    const multiZoneInput = {
      zones: [
        {
          placement: 'default' as const,
          riskTier: 'TIER_1_PLATEN' as const,
          specProvenance: 'MANUAL_ESTIMATE' as const,
        },
        {
          placement: 'back' as const,
          riskTier: 'TIER_2_GEOMETRY' as const,
          specProvenance: 'CATEGORY_FALLBACK' as const,
        },
        {
          placement: 'sleeve_left' as const,
          riskTier: 'TIER_3_STRUCTURAL' as const,
          specProvenance: 'VISUAL_CALIBRATED' as const,
        },
      ],
      adminSpecOverride: overrides[1] ?? null,
    };
    expect(evaluatePublishingEligibilityClient(multiZoneInput)).toEqual(
      evaluatePublishingEligibility(multiZoneInput),
    );
  });
});

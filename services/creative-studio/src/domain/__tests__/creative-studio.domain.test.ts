import type { CreateMockupRenderJobRequest, PrintSpecDocumentDto } from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import { ArtworkPackage } from '../entities/artwork-package.js';
import {
  MockupRenderJob,
  deriveMockupJobStatus,
  validateMockupPlacementBounds,
} from '../entities/mockup-render-job.js';
import {
  evaluateArtworkPreflight,
  resolveDynamicPrintProfiles,
} from '../entities/print-profile.js';
import {
  computeCalibrationGridDimensions,
  rankPrintSpecSuggestions,
} from '../entities/print-spec-document.js';
import { resolveGuidedReferencePhotos } from '../entities/product-reference-photo.js';
import {
  evaluateBlankFamilyReadiness,
  inferTextilePattern,
  normalizeColorSlug,
  resolveStudioBlankBaseFromPool,
} from '../entities/studio-blank-base.js';

describe('creative-studio Domain Layer', () => {
  it('validates 300 DPI and alpha transparency against PrintProfiles (INV-PRINT-01 / INV-PRINT-02)', () => {
    const valid = evaluateArtworkPreflight({
      widthPx: 3600,
      heightPx: 4800,
      hasAlpha: true,
    });
    expect(valid.ok).toBe(true);
    if (!valid.ok) return;
    expect(valid.value.compatibleProfileIds).toContain('t-shirt-front');
    expect(valid.value.compatibleProfileIds).toContain('mug-11oz-wrap');
    expect(valid.value.compatibleProfileIds).toContain('tote-front');

    const opaqueDtg = evaluateArtworkPreflight(
      { widthPx: 4000, heightPx: 5000, hasAlpha: false },
      't-shirt-front',
    );
    expect(opaqueDtg.ok).toBe(true);
    if (!opaqueDtg.ok) return;
    expect(opaqueDtg.value.compatibleProfileIds).toEqual([]);
    expect(opaqueDtg.value.preflightChecks[0]?.reasons[0]).toContain('transparent alpha');

    const pkgFail = ArtworkPackage.create({
      id: 'art-low-res',
      title: 'Too small',
      contentHash: 'abc',
      storageKey: 'artwork/abc.png',
      thumbnailKey: 'artwork/abc.thumb.webp',
      mimeType: 'image/png',
      widthPx: 600,
      heightPx: 600,
      hasAlpha: true,
      colorSpace: 'srgb',
      fileSizeBytes: 1024,
      uploadedBy: 'op-1',
    });
    expect(pkgFail.ok).toBe(false);
    if (!pkgFail.ok) {
      expect(pkgFail.error.code).toBe('ARTWORK_PREFLIGHT_FAILED');
    }
  });

  it('enforces placement bounds, color limits, AI scene cap, and partial success status', () => {
    expect(validateMockupPlacementBounds({ xOffsetPx: 0, yOffsetPx: 0, scale: 1 }).ok).toBe(true);
    expect(validateMockupPlacementBounds({ xOffsetPx: 600, yOffsetPx: 0, scale: 1 }).ok).toBe(
      false,
    );
    expect(validateMockupPlacementBounds({ xOffsetPx: 0, yOffsetPx: 0, scale: 2.5 }).ok).toBe(
      false,
    );

    const tooManyAi = MockupRenderJob.createPending({
      jobId: 'job-1',
      workflowId: 'wf-1',
      idempotencyKey: 'idem-1',
      requestedBy: 'op-1',
      request: {
        targetType: 'OFFER',
        targetId: 'offer-1',
        category: 't-shirt',
        artworkPackageId: 'art-1',
        printProfileId: 't-shirt-front',
        placement: 'default',
        colors: [{ colorHex: '#111111' }],
        aiScenePresets: [
          'minimal-studio-model',
          'cafe-tabletop',
          'gallery-wall-frame',
          'urban-streetwear',
          'minimal-studio-model',
        ] as unknown as NonNullable<CreateMockupRenderJobRequest['aiScenePresets']>,
      },
    });
    expect(tooManyAi.ok).toBe(false);
    if (!tooManyAi.ok) {
      expect(tooManyAi.error.code).toBe('AI_SCENE_LIMIT_EXCEEDED');
    }

    expect(
      deriveMockupJobStatus([
        {
          kind: 'STUDIO_2D',
          colorHex: '#111111',
          view: 'front',
          scenePreset: null,
          outcome: 'CREATED',
          mockupAssetId: 'm-1',
          errorCode: null,
          errorMessage: null,
        },
        {
          kind: 'AI_LIFESTYLE',
          colorHex: '#111111',
          view: 'front',
          scenePreset: 'minimal-studio-model',
          outcome: 'FAILED',
          mockupAssetId: null,
          errorCode: 'GEMINI_ERROR',
          errorMessage: 'rate limited',
        },
      ]),
    ).toBe('PARTIAL_SUCCESS');
  });

  it('dynamically derives per-Offer PrintProfiles from Gelato variant dimensions and placement codes', () => {
    // 1. Multi-size poster chooses largest variant (500x700 mm + 3 mm bleed)
    const posterProfiles = resolveDynamicPrintProfiles({
      targetId: 'offer-poster-1',
      category: 'poster',
      catalogUid: 'posters',
      familyName: 'Fine Art Matte Poster',
      variants: [
        {
          externalProductUid: 'posters_30x40_mm',
          dimensions: [
            { key: 'Width', value: '300', measureUnit: 'mm' },
            { key: 'Height', value: '400', measureUnit: 'mm' },
            { key: 'Bleed', value: '3', measureUnit: 'mm' },
          ],
        },
        {
          externalProductUid: 'posters_50x70_mm',
          dimensions: [
            { key: 'Width', value: '500', measureUnit: 'mm' },
            { key: 'Height', value: '700', measureUnit: 'mm' },
            { key: 'Bleed', value: '3', measureUnit: 'mm' },
          ],
        },
      ],
    });
    expect(posterProfiles).toHaveLength(1);
    expect(posterProfiles[0]!.source).toBe('DYNAMIC_VARIANT');
    expect(posterProfiles[0]!.widthInches).toBeCloseTo(19.92, 1);
    expect(posterProfiles[0]!.heightInches).toBeCloseTo(27.8, 1);
    expect(posterProfiles[0]!.requireAlpha).toBe(false);

    // 2. Format token fallback when Width/Height dimensions absent
    const a3Profiles = resolveDynamicPrintProfiles({
      targetId: 'offer-a3',
      category: 'poster',
      variants: [
        {
          externalProductUid: 'posters_pf_a3',
          options: { PaperFormat: 'a3' },
          dimensions: [],
        },
      ],
    });
    expect(a3Profiles[0]!.source).toBe('DYNAMIC_VARIANT');
    expect(a3Profiles[0]!.widthInches).toBeCloseTo(11.94, 1);
    expect(a3Profiles[0]!.heightInches).toBeCloseTo(16.79, 1);

    // 3. Mug wraparound from Diameter + Height
    const mugProfiles = resolveDynamicPrintProfiles({
      targetId: 'offer-mug-1',
      category: 'mug',
      variants: [
        {
          externalProductUid: 'mug_product_11oz',
          dimensions: [
            { key: 'Diameter', value: '80', measureUnit: 'mm' },
            { key: 'Height', value: '96', measureUnit: 'mm' },
          ],
        },
      ],
    });
    expect(mugProfiles[0]!.source).toBe('DYNAMIC_VARIANT');
    expect(mugProfiles[0]!.widthInches).toBeCloseTo(8.41, 1);
    expect(mugProfiles[0]!.heightInches).toBeCloseTo(3.5, 1);

    // 4. DTG apparel with 4-4_lslv_inlbl derives default, back, sleeve_left, neck_inner
    const apparelProfiles = resolveDynamicPrintProfiles({
      targetId: 'offer-tee-1',
      category: 't-shirt',
      familyAttributes: { GarmentPrint: '4-4_lslv_inlbl' },
      variants: [
        {
          externalProductUid: 'tee_xxs',
          dimensions: [
            { key: 'Width', value: '401', measureUnit: 'mm' },
            { key: 'Height', value: '715.6', measureUnit: 'mm' },
          ],
        },
        {
          externalProductUid: 'tee_l',
          dimensions: [
            { key: 'Width', value: '540', measureUnit: 'mm' },
            { key: 'Height', value: '760', measureUnit: 'mm' },
          ],
        },
      ],
    });
    expect(apparelProfiles.map((p) => p.placement)).toEqual([
      'default',
      'back',
      'sleeve_left',
      'neck_inner',
    ]);
    expect(apparelProfiles[0]!.source).toBe('DYNAMIC_VARIANT');
    expect(apparelProfiles[0]!.requireAlpha).toBe(true);

    // 5. Fallback to category preset when variants array is empty
    const fallbackProfiles = resolveDynamicPrintProfiles({
      category: 'tote',
      variants: [],
    });
    expect(fallbackProfiles).toHaveLength(1);
    expect(fallbackProfiles[0]!.source).toBe('CATEGORY_FALLBACK');
    expect(fallbackProfiles[0]!.id).toBe('tote-front');

    // 6. Real Gelato Gildan 5000B dimensions ignore folded 5 mm Length/Thickness
    const gildanProfiles = resolveDynamicPrintProfiles({
      targetId: 'offer-gildan-5000b',
      category: 't-shirt',
      variants: [
        {
          externalProductUid: 'gildan-5000b-s',
          dimensions: [
            { key: 'Width', value: '350', measureUnit: 'mm' },
            { key: 'Height', value: '440', measureUnit: 'mm' },
            { key: 'Length', value: '5', measureUnit: 'mm' },
            { key: 'Thickness', value: '5', measureUnit: 'mm' },
            { key: 'Garmenthalfchest', value: '406', measureUnit: 'mm' },
            { key: 'Garmentlength', value: '521', measureUnit: 'mm' },
          ],
        },
      ],
    });
    expect(gildanProfiles[0]!.widthInches).toBeGreaterThanOrEqual(10);
    expect(gildanProfiles[0]!.heightInches).toBeGreaterThanOrEqual(11);
  });

  it('infers TextilePattern, resolves 3-tier StudioBlankBase hierarchy, and evaluates family readiness', () => {
    expect(inferTextilePattern({ category: 'mug', colorName: 'White' })).toBe('RIGID');
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'Sport Heather Grey' })).toBe(
      'HEATHER',
    );
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'sport-grey' })).toBe('HEATHER');
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'Woodland Camo' })).toBe(
      'PATTERNED',
    );
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'Garment-Dyed Sage' })).toBe(
      'GARMENT_DYED',
    );
    expect(inferTextilePattern({ category: 't-shirt', colorName: 'Pitch Black' })).toBe('SOLID');
    expect(normalizeColorSlug('Heather Navy')).toBe('heather-navy');

    const pool = [
      {
        id: 'sb-solid',
        blankFamilyKey: 'gelato-sttu200',
        category: 't-shirt' as const,
        view: 'front',
        title: 'Solid White Base',
        textilePattern: 'SOLID' as const,
        colorSlug: null,
        tintMode: 'RECOLOR' as const,
        printZone: { xPx: 327, yPx: 230, widthPx: 345, heightPx: 460, rotationDeg: 0 },
        outputSizePx: 1000,
        isActive: true,
      },
      {
        id: 'sb-heather',
        blankFamilyKey: 'gelato-sttu200',
        category: 't-shirt' as const,
        view: 'front',
        title: 'Heather Grey Base',
        textilePattern: 'HEATHER' as const,
        colorSlug: null,
        tintMode: 'RECOLOR' as const,
        printZone: { xPx: 327, yPx: 230, widthPx: 345, heightPx: 460, rotationDeg: 0 },
        outputSizePx: 1000,
        isActive: true,
      },
      {
        id: 'sb-camo',
        blankFamilyKey: 'gelato-sttu200',
        category: 't-shirt' as const,
        view: 'front',
        title: 'Woodland Camo Base',
        textilePattern: 'PATTERNED' as const,
        colorSlug: 'woodland-camo',
        tintMode: 'NONE' as const,
        printZone: { xPx: 327, yPx: 230, widthPx: 345, heightPx: 460, rotationDeg: 0 },
        outputSizePx: 1000,
        isActive: true,
      },
    ];

    const solidRes = resolveStudioBlankBaseFromPool(
      {
        category: 't-shirt',
        view: 'front',
        blankFamilyKey: 'gelato-sttu200',
        colorName: 'Black',
      },
      pool,
    );
    expect(solidRes.base.id).toBe('sb-solid');
    expect(solidRes.resolvedTier).toBe('RECOLOR');
    expect(solidRes.missingPatternOverride).toBe(false);

    const heatherRes = resolveStudioBlankBaseFromPool(
      {
        category: 't-shirt',
        view: 'front',
        blankFamilyKey: 'gelato-sttu200',
        colorName: 'Heather Forest',
      },
      pool,
    );
    expect(heatherRes.base.id).toBe('sb-heather');
    expect(heatherRes.resolvedTier).toBe('RECOLOR');

    const camoExact = resolveStudioBlankBaseFromPool(
      {
        category: 't-shirt',
        view: 'front',
        blankFamilyKey: 'gelato-sttu200',
        colorName: 'Woodland Camo',
      },
      pool,
    );
    expect(camoExact.base.id).toBe('sb-camo');
    expect(camoExact.resolvedTier).toBe('NONE');

    // Uncalibrated patterned colorway flags missingPatternOverride instead of solid recolor
    const tieDyeMissing = resolveStudioBlankBaseFromPool(
      {
        category: 't-shirt',
        view: 'front',
        blankFamilyKey: 'gelato-sttu200',
        colorName: 'Ocean Tie-Dye',
      },
      pool,
    );
    expect(tieDyeMissing.resolvedTier).toBe('SVG');
    expect(tieDyeMissing.missingPatternOverride).toBe(true);

    const readiness = evaluateBlankFamilyReadiness(
      [
        {
          blankFamilyKey: 'gelato-sttu200',
          category: 't-shirt',
          views: ['front'],
          colors: [
            { colorHex: '#25282A', colorName: 'Black' },
            { colorHex: '#8C9089', colorName: 'Heather Grey' },
            { colorHex: '#4A5D3F', colorName: 'Woodland Camo' },
          ],
        },
        {
          blankFamilyKey: 'gelato-tie-dye-missing',
          category: 't-shirt',
          views: ['front'],
          colors: [{ colorHex: '#00AAFF', colorName: 'Rainbow Tie-Dye' }],
        },
      ],
      pool,
    );
    expect(readiness[0]!.status).toBe('PHOTOREAL_READY');
    expect(readiness[0]!.missingPatternColorSlugs).toEqual([]);
    expect(readiness[1]!.status).toBe('SVG_FALLBACK');
    expect(readiness[1]!.missingPatternColorSlugs).toEqual(['rainbow-tie-dye']);

    const partialReadiness = evaluateBlankFamilyReadiness(
      [
        {
          blankFamilyKey: 'gelato-sttu200',
          category: 't-shirt',
          views: ['front'],
          colors: [
            { colorHex: '#25282A', colorName: 'Black' },
            { colorHex: '#00AAFF', colorName: 'Ocean Tie-Dye' },
          ],
        },
      ],
      pool,
    );
    expect(partialReadiness[0]!.status).toBe('PARTIAL');
    expect(partialReadiness[0]!.missingPatternColorSlugs).toEqual(['ocean-tie-dye']);

    // When only a HEATHER RECOLOR base is uploaded, SOLID colorways reuse it instead of SVG fallback
    const heatherOnlyPool = [
      {
        ...pool[1]!,
        id: 'sb-heather-only',
        blankFamilyKey: 'gildan-5000b',
      },
    ];
    const solidViaHeather = resolveStudioBlankBaseFromPool(
      {
        category: 't-shirt',
        view: 'front',
        blankFamilyKey: 'gildan-5000b',
        colorName: 'Navy',
      },
      heatherOnlyPool,
    );
    expect(solidViaHeather.base.id).toBe('sb-heather-only');
    expect(solidViaHeather.resolvedTier).toBe('RECOLOR');
    expect(solidViaHeather.missingPatternOverride).toBe(false);

    const heatherOnlyReadiness = evaluateBlankFamilyReadiness(
      [
        {
          blankFamilyKey: 'gildan-5000b',
          category: 't-shirt',
          views: ['front'],
          colors: [
            { colorHex: '#C8C9C7', colorName: 'Ash' },
            { colorHex: '#263147', colorName: 'Navy' },
            { colorHex: '#25282A', colorName: 'Black' },
          ],
        },
      ],
      heatherOnlyPool,
    );
    expect(heatherOnlyReadiness[0]!.status).toBe('PHOTOREAL_READY');
  });

  it('resolves ProductReferencePhoto by role and colorSlug priority without leaking swatches (Spec 009)', () => {
    const baseFront = {
      id: 'ref-base-front',
      blankFamilyKey: 'fam-camo',
      category: 't-shirt' as const,
      view: 'front',
      label: 'Base Front',
      notes: null,
      colorSlug: null,
      textilePattern: null,
      patternSubtype: null,
      photoRole: 'PRODUCT_BASE' as const,
      contentHash: 'h1',
      storageKey: 'reference-photos/h1.png',
      mimeType: 'image/png' as const,
      widthPx: 1000,
      heightPx: 1000,
      imageUrl: '/v1/reference-photos/ref-base-front/image',
      createdBy: 'op-1',
      createdAt: '2026-12-11T00:00:00.000Z',
    };
    const camoExact = {
      ...baseFront,
      id: 'ref-camo-exact',
      label: 'Woodland Camo Front',
      colorSlug: 'woodland-camo',
      textilePattern: 'PATTERNED' as const,
      patternSubtype: 'ALLOVER_REPEAT' as const,
      photoRole: 'COLORWAY_EXACT' as const,
    };
    const tieDyeSwatch = {
      ...baseFront,
      id: 'ref-tiedye-swatch',
      label: 'Spiral Tie-Dye Swatch',
      colorSlug: 'spiral-tie-dye',
      textilePattern: 'PATTERNED' as const,
      patternSubtype: 'ORGANIC_DYE' as const,
      photoRole: 'PATTERN_SWATCH' as const,
    };
    const pool = [baseFront, camoExact, tieDyeSwatch];

    const exact = resolveGuidedReferencePhotos({
      photos: pool,
      view: 'front',
      colorSlug: 'woodland-camo',
      colorName: 'Woodland Camo',
      textilePattern: 'PATTERNED',
    });
    expect(exact.mode).toBe('EXACT_PHOTO');
    expect(exact.skipRecolor).toBe(true);
    expect(exact.basePhotos.map((p) => p.id)).toEqual(['ref-camo-exact']);
    expect(exact.swatchPhoto).toBeNull();

    const swatch = resolveGuidedReferencePhotos({
      photos: pool,
      view: 'back',
      colorSlug: 'spiral-tie-dye',
      colorName: 'Spiral Tie-Dye',
      textilePattern: 'PATTERNED',
    });
    expect(swatch.mode).toBe('SWATCH_TRANSFER');
    expect(swatch.skipRecolor).toBe(false);
    expect(swatch.basePhotos.map((p) => p.id)).toEqual(['ref-base-front']);
    expect(swatch.swatchPhoto?.id).toBe('ref-tiedye-swatch');

    const contrast = resolveGuidedReferencePhotos({
      photos: pool,
      view: 'front',
      colorSlug: 'white-black',
      colorName: 'White / Black',
      colorHex: '#F4F6F8',
      textilePattern: 'PATTERNED',
      patternSubtype: 'CONTRAST_TRIM',
      contrastSpec: { bodyHex: '#F4F6F8', accentHex: '#1F2429', accentZone: 'sleeves' },
    });
    expect(contrast.mode).toBe('CONTRAST_SPLIT');
    expect(contrast.skipRecolor).toBe(false);
    expect(contrast.basePhotos.map((p) => p.id)).toEqual(['ref-base-front']);

    const solid = resolveGuidedReferencePhotos({
      photos: pool,
      view: 'front',
      colorSlug: 'black',
      colorName: 'Black',
      colorHex: '#1F2429',
      textilePattern: 'SOLID',
    });
    expect(solid.mode).toBe('SOLID_RECOLOR');
    expect(solid.basePhotos.map((p) => p.id)).toEqual(['ref-base-front']);

    const original = resolveGuidedReferencePhotos({
      photos: pool,
      view: 'front',
    });
    expect(original.mode).toBe('ORIGINAL');
    expect(original.skipRecolor).toBe(true);
    expect(original.basePhotos.map((p) => p.id)).toEqual(['ref-base-front']);
  });

  it('applies unverified safe-margin expansion and propagates hardBorderNearEdgeWarning without blocking (Spec 010)', () => {
    const manualRes = evaluateArtworkPreflight(
      {
        widthPx: 3600,
        heightPx: 4800,
        hasAlpha: true,
        hardBorderNearEdgeWarning: true,
      },
      't-shirt-front',
      undefined,
      { specProvenance: 'MANUAL_ESTIMATE' },
    );
    expect(manualRes.ok).toBe(true);
    if (!manualRes.ok) return;
    expect(manualRes.value.compatibleProfileIds).toEqual(['t-shirt-front']);
    expect(manualRes.value.preflightChecks[0]?.unverifiedSafeMarginApplied).toBe(true);
    expect(manualRes.value.preflightChecks[0]?.hardBorderNearEdgeWarning).toBe(true);

    const verifiedRes = evaluateArtworkPreflight(
      {
        widthPx: 3600,
        heightPx: 4800,
        hasAlpha: true,
        hardBorderNearEdgeWarning: false,
      },
      't-shirt-front',
      undefined,
      { specProvenance: 'SUPPLIER_GUIDE' },
    );
    expect(verifiedRes.ok).toBe(true);
    if (!verifiedRes.ok) return;
    expect(verifiedRes.value.preflightChecks[0]?.unverifiedSafeMarginApplied).toBeUndefined();
    expect(verifiedRes.value.preflightChecks[0]?.hardBorderNearEdgeWarning).toBeUndefined();
  });

  it('ranks blank-matching print-spec suggestions safely and enforces calibration grid limits (Spec 011)', () => {
    const makeSpec = (overrides: Partial<PrintSpecDocumentDto>): PrintSpecDocumentDto => ({
      id: 'spec-1',
      contentHash: 'hash-1',
      sourceFilename: 'guide.pdf',
      sourceMimeType: 'application/pdf',
      pageCount: 1,
      previewStorageKey: 'print-specs/hash-1/preview.png',
      previewUrl: '/v1/print-specs/spec-1/preview',
      detectedAreas: [
        {
          placement: 'default',
          widthInches: 12,
          heightInches: 16,
          widthCm: 30.5,
          heightCm: 40.6,
          requiredWidthPx: 3600,
          requiredHeightPx: 4800,
          minDpi: 300,
          confidence: 'HIGH',
        },
      ],
      confidence: 'HIGH',
      parserNotes: [],
      category: 't-shirt',
      manufacturer: null,
      manufacturerSku: null,
      catalogUid: null,
      blankFamilyKey: null,
      createdBy: 'op-1',
      createdAt: '2026-12-17T00:00:00.000Z',
      ...overrides,
    });

    const bcDoc = makeSpec({
      id: 'spec-bc',
      manufacturer: 'Bella+Canvas',
      manufacturerSku: '3001',
      catalogUid: 'apparel_tee_bc3001',
      blankFamilyKey: 'bella-canvas-3001-dtg',
      createdAt: '2026-12-17T00:01:00.000Z',
    });
    const unbrandedDoc = makeSpec({
      id: 'spec-none',
      manufacturer: 'none',
      manufacturerSku: '-1',
      blankFamilyKey: 'generic-unbranded-tee',
      createdAt: '2026-12-17T00:02:00.000Z',
    });
    const equivDoc = makeSpec({
      id: 'spec-equiv',
      manufacturer: 'Gildan',
      manufacturerSku: '5000',
      blankFamilyKey: 'gildan-5000',
      detectedAreas: [
        {
          placement: 'back',
          widthInches: 12.2,
          heightInches: 15.8,
          widthCm: 31,
          heightCm: 40.1,
          requiredWidthPx: 3660,
          requiredHeightPx: 4740,
          minDpi: 300,
          confidence: 'HIGH',
        },
      ],
      createdAt: '2026-12-17T00:03:00.000Z',
    });

    const ranked = rankPrintSpecSuggestions([unbrandedDoc, equivDoc, bcDoc], {
      category: 't-shirt',
      manufacturer: '  bella+canvas ',
      manufacturerSku: '3001',
      catalogUid: 'apparel_tee_bc3001',
      blankFamilyKey: 'bella-canvas-3001-dtg-v2',
      placement: 'default',
      widthInches: 12,
      heightInches: 16,
    });
    expect(ranked[0]?.spec.id).toBe('spec-bc');
    expect(ranked[0]?.matchConfidence).toBe('EXACT_MANUFACTURER_SKU');

    // Querying with Gelato sentinel "none" must never match EXACT_MANUFACTURER_SKU
    const sentinelRanked = rankPrintSpecSuggestions([unbrandedDoc, bcDoc], {
      category: 't-shirt',
      manufacturer: 'none',
      manufacturerSku: 'none',
    });
    expect(sentinelRanked.some((s) => s.matchConfidence === 'EXACT_MANUFACTURER_SKU')).toBe(false);

    // Dimension equivalence respects placement filter
    const dimRanked = rankPrintSpecSuggestions([equivDoc], {
      category: 't-shirt',
      placement: 'back',
      widthInches: 12,
      heightInches: 16,
    });
    expect(dimRanked.map((s) => s.spec.id)).toEqual(['spec-equiv']);
    expect(dimRanked[0]?.matchConfidence).toBe('EQUIVALENT_CATEGORY_DIMENSIONS');

    // Calibration grid memory guardrails
    expect(computeCalibrationGridDimensions(12, 16, 300)).toEqual({
      widthPx: 3600,
      heightPx: 4800,
      dpi: 300,
      withinLimits: true,
    });
    expect(computeCalibrationGridDimensions(40, 40, 300).withinLimits).toBe(false);
  });
});

import type { CreateMockupRenderJobRequest } from '@cilqe/generated-types';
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
  });
});

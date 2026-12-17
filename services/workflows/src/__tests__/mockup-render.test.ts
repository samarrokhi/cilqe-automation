import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleWorkflowCode } from '@temporalio/worker';
import type { MockupRenderJobProgress } from '@cilqe/temporal-contracts';
import { describe, expect, it, vi } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('mockupRenderWorkflow determinism & orchestration', () => {
  it('bundles workflows cleanly for Temporal V8 isolate', async () => {
    const workflowsPath = path.resolve(__dirname, '../workflows/index.ts');
    const bundle = await bundleWorkflowCode({ workflowsPath });
    expect(bundle.code.length).toBeGreaterThan(0);
  });

  it('completes STUDIO_2D and AI_LIFESTYLE scenes, exposes query state, and isolates AI failures as PARTIAL_SUCCESS', async () => {
    let queryHandler: (() => MockupRenderJobProgress) | null = null;
    const renderStudioComposite = vi.fn(async (input: { colorHex: string }) => ({
      mockupAssetId: `studio-${input.colorHex}`,
    }));
    const generateAiLifestyleScene = vi.fn(async (input: { scenePreset: string }) => {
      if (input.scenePreset === 'urban-streetwear') {
        throw new Error('Gemini 429 quota exceeded');
      }
      return { mockupAssetId: `ai-${input.scenePreset}` };
    });
    const recordMockupJobState = vi.fn(async () => undefined);

    vi.resetModules();
    vi.doMock('@temporalio/workflow', () => ({
      defineQuery: (name: string) => name,
      setHandler: (_q: string, fn: () => MockupRenderJobProgress) => {
        queryHandler = fn;
      },
      proxyActivities: () => ({
        renderStudioComposite,
        generateAiLifestyleScene,
        recordMockupJobState,
      }),
    }));

    const { mockupRenderWorkflow } = await import('../workflows/mockup-render.workflow.js');

    const completed = await mockupRenderWorkflow({
      jobId: 'job-ok',
      targetType: 'OFFER',
      targetId: 'offer-1',
      category: 't-shirt',
      artworkPackageId: 'art-1',
      printProfileId: 't-shirt-front',
      placement: 'default',
      colors: [{ colorHex: '#111111' }, { colorHex: '#FFFFFF' }],
      views: ['front'],
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
      aiScenePresets: ['minimal-studio-model'],
      requestedBy: 'op-1',
    });

    expect(completed.status).toBe('COMPLETED');
    expect(completed.items).toHaveLength(3);
    expect(queryHandler!()).toEqual(completed);

    const partial = await mockupRenderWorkflow({
      jobId: 'job-partial',
      targetType: 'OFFER',
      targetId: 'offer-1',
      category: 't-shirt',
      artworkPackageId: 'art-1',
      printProfileId: 't-shirt-front',
      placement: 'default',
      colors: [{ colorHex: '#111111' }],
      views: ['front'],
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
      aiScenePresets: ['minimal-studio-model', 'urban-streetwear'],
      requestedBy: 'op-1',
    });

    expect(partial.status).toBe('PARTIAL_SUCCESS');
    expect(partial.items.filter((i) => i.outcome === 'CREATED')).toHaveLength(2);
    expect(partial.items.find((i) => i.scenePreset === 'urban-streetwear')?.outcome).toBe('FAILED');
    expect(recordMockupJobState).toHaveBeenLastCalledWith(
      expect.objectContaining({ jobId: 'job-partial', status: 'PARTIAL_SUCCESS' }),
    );

    // Verify blankFamilyKey, textile metadata, and aiHeroColors propagation
    renderStudioComposite.mockClear();
    generateAiLifestyleScene.mockClear();
    const heroResult = await mockupRenderWorkflow({
      jobId: 'job-hero',
      targetType: 'OFFER',
      targetId: 'offer-hero',
      category: 't-shirt',
      blankFamilyKey: 'gelato-sttu200',
      artworkPackageId: 'art-1',
      printProfileId: 't-shirt-front',
      placement: 'default',
      colors: [
        {
          colorHex: '#25282A',
          colorName: 'Black',
          colorSlug: 'black',
          textilePattern: 'SOLID',
        },
        {
          colorHex: '#8D9089',
          colorName: 'Heather Grey',
          colorSlug: 'heather-grey',
          textilePattern: 'HEATHER',
        },
      ],
      views: ['front'],
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
      aiScenePresets: ['minimal-studio-model', 'cafe-tabletop'],
      aiHeroColors: ['#8D9089'],
      requestedBy: 'op-1',
    });

    expect(heroResult.status).toBe('COMPLETED');
    expect(renderStudioComposite).toHaveBeenCalledWith(
      expect.objectContaining({
        blankFamilyKey: 'gelato-sttu200',
        colorHex: '#8D9089',
        colorName: 'Heather Grey',
        colorSlug: 'heather-grey',
        textilePattern: 'HEATHER',
      }),
    );
    expect(generateAiLifestyleScene).toHaveBeenCalledWith(
      expect.objectContaining({
        referenceMockupAssetId: 'studio-#8D9089',
        colorHex: '#8D9089',
        colorName: 'Heather Grey',
        textilePattern: 'HEATHER',
        scenePreset: 'minimal-studio-model',
      }),
    );

    // Verify Spec 008 guided AI inputs propagation
    renderStudioComposite.mockClear();
    generateAiLifestyleScene.mockClear();
    const guidedResult = await mockupRenderWorkflow({
      jobId: 'job-guided',
      targetType: 'OFFER',
      targetId: 'offer-guided',
      category: 't-shirt',
      blankFamilyKey: 'gelato-sttu200',
      artworkPackageId: 'art-1',
      printProfileId: 't-shirt-front',
      placement: 'default',
      colors: [{ colorHex: '#18181B', colorName: 'Black' }],
      views: ['front'],
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
      aiScenePresets: ['minimal-studio-model'],
      referencePhotoIds: ['photo-1', 'photo-2'],
      printSpecIds: ['spec-1'],
      placementNotes: '3 inches below collar',
      widthInches: 12,
      heightInches: 16,
      useGuidedAi: true,
      requestedBy: 'op-1',
    });
    expect(guidedResult.status).toBe('COMPLETED');
    expect(renderStudioComposite).toHaveBeenCalledWith(
      expect.objectContaining({
        referencePhotoIds: ['photo-1', 'photo-2'],
        printSpecIds: ['spec-1'],
        placementNotes: '3 inches below collar',
        widthInches: 12,
        heightInches: 16,
        useGuidedAi: true,
      }),
    );
    expect(generateAiLifestyleScene).toHaveBeenCalledWith(
      expect.objectContaining({
        blankFamilyKey: 'gelato-sttu200',
        referencePhotoIds: ['photo-1', 'photo-2'],
        printSpecIds: ['spec-1'],
        placementNotes: '3 inches below collar',
        widthInches: 12,
        heightInches: 16,
      }),
    );

    // Verify patterned colorways sharing fallback colorHex do not collide and propagate pattern metadata
    renderStudioComposite.mockClear();
    generateAiLifestyleScene.mockClear();
    const patternedResult = await mockupRenderWorkflow({
      jobId: 'job-patterned',
      targetType: 'OFFER',
      targetId: 'offer-patterned',
      category: 't-shirt',
      blankFamilyKey: 'raglan-family',
      artworkPackageId: 'art-1',
      printProfileId: 't-shirt-front',
      placement: 'default',
      colors: [
        {
          colorHex: '#475569',
          colorName: 'Woodland Camo',
          colorSlug: 'woodland-camo',
          textilePattern: 'PATTERNED',
          patternSubtype: 'ALLOVER_REPEAT',
        },
        {
          colorHex: '#475569',
          colorName: 'White / Black',
          colorSlug: 'white-black',
          textilePattern: 'PATTERNED',
          patternSubtype: 'CONTRAST_TRIM',
          contrastSpec: { bodyHex: '#F4F6F8', accentHex: '#1F2429', accentZone: 'sleeves' },
        },
      ],
      views: ['front'],
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
      aiScenePresets: ['minimal-studio-model'],
      aiHeroColors: ['white-black'],
      requestedBy: 'op-1',
    });
    expect(patternedResult.status).toBe('COMPLETED');
    expect(renderStudioComposite).toHaveBeenCalledTimes(2);
    expect(renderStudioComposite).toHaveBeenCalledWith(
      expect.objectContaining({
        colorSlug: 'white-black',
        patternSubtype: 'CONTRAST_TRIM',
        contrastSpec: { bodyHex: '#F4F6F8', accentHex: '#1F2429', accentZone: 'sleeves' },
      }),
    );
    expect(generateAiLifestyleScene).toHaveBeenCalledWith(
      expect.objectContaining({
        colorSlug: 'white-black',
        patternSubtype: 'CONTRAST_TRIM',
        contrastSpec: { bodyHex: '#F4F6F8', accentHex: '#1F2429', accentZone: 'sleeves' },
      }),
    );

    // Verify Spec 010 specProvenance and visualCalibration propagation
    renderStudioComposite.mockClear();
    generateAiLifestyleScene.mockClear();
    const visualCalibration = {
      referencePhotoId: 'photo-hoodie-1',
      region: {
        xNorm: 0.28,
        yNorm: 0.24,
        widthNorm: 0.44,
        heightNorm: 0.42,
        anchorMode: 'TOP_CENTER' as const,
      },
      exclusionZones: [
        { kind: 'POCKET' as const, xNorm: 0.25, yNorm: 0.72, widthNorm: 0.5, heightNorm: 0.18 },
      ],
      updatedAt: '2026-12-17T00:00:00.000Z',
    };
    const calibratedResult = await mockupRenderWorkflow({
      jobId: 'job-calibrated-010',
      targetType: 'OFFER',
      targetId: 'offer-cal-010',
      category: 'hoodie',
      blankFamilyKey: 'hoodie-family',
      artworkPackageId: 'art-1',
      printProfileId: 'hoodie-front',
      placement: 'default',
      colors: [{ colorHex: '#1F2429', colorName: 'Black', colorSlug: 'black' }],
      views: ['front'],
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
      aiScenePresets: ['minimal-studio-model'],
      referencePhotoIds: ['photo-hoodie-1'],
      useGuidedAi: true,
      specProvenance: 'VISUAL_CALIBRATED',
      visualCalibration,
      requestedBy: 'op-1',
    });
    expect(calibratedResult.status).toBe('COMPLETED');
    expect(renderStudioComposite).toHaveBeenCalledWith(
      expect.objectContaining({
        specProvenance: 'VISUAL_CALIBRATED',
        visualCalibration,
      }),
    );
    expect(generateAiLifestyleScene).toHaveBeenCalledWith(
      expect.objectContaining({
        specProvenance: 'VISUAL_CALIBRATED',
        visualCalibration,
      }),
    );

    vi.doUnmock('@temporalio/workflow');
  });
});

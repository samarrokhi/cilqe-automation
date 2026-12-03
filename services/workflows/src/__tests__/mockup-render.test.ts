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

    vi.doUnmock('@temporalio/workflow');
  });
});

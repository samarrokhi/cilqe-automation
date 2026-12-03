import { defineQuery, proxyActivities, setHandler } from '@temporalio/workflow';
import {
  QUERIES,
  TASK_QUEUES,
  type CreativeStudioActivities,
  type MockupRenderItemOutcome,
  type MockupRenderJobProgress,
  type MockupRenderJobStatus,
  type MockupRenderWorkflowInput,
} from '@cilqe/temporal-contracts';

const { renderStudioComposite, generateAiLifestyleScene, recordMockupJobState } =
  proxyActivities<CreativeStudioActivities>({
    taskQueue: TASK_QUEUES.CREATIVE_ACTIVITIES,
    startToCloseTimeout: '2 minutes',
    retry: {
      initialInterval: '1 second',
      backoffCoefficient: 2,
      maximumAttempts: 3,
      nonRetryableErrorTypes: [
        'ARTWORK_PACKAGE_NOT_FOUND',
        'PRINT_PROFILE_NOT_FOUND',
        'INVALID_PLACEMENT_OFFSET',
      ],
    },
  });

export const getMockupJobStatusQuery = defineQuery<MockupRenderJobProgress>(
  QUERIES.GET_MOCKUP_JOB_STATUS,
);

function deriveStatus(items: readonly MockupRenderItemOutcome[]): MockupRenderJobStatus {
  if (items.length === 0) return 'FAILED';
  const created = items.filter((i) => i.outcome === 'CREATED').length;
  const failed = items.filter((i) => i.outcome === 'FAILED').length;
  if (created === 0) return 'FAILED';
  if (failed > 0) return 'PARTIAL_SUCCESS';
  return 'COMPLETED';
}

export async function mockupRenderWorkflow(
  input: MockupRenderWorkflowInput,
): Promise<MockupRenderJobProgress> {
  let currentStatus: MockupRenderJobStatus = 'RUNNING';
  const items: MockupRenderItemOutcome[] = [];

  setHandler(getMockupJobStatusQuery, () => ({
    jobId: input.jobId,
    status: currentStatus,
    items: [...items],
  }));

  await recordMockupJobState({
    jobId: input.jobId,
    status: 'RUNNING',
    items: [],
  });

  let firstStudioAsset: { id: string; colorHex: string; view: string } | null = null;

  for (const color of input.colors) {
    for (const view of input.views) {
      try {
        const res = await renderStudioComposite({
          jobId: input.jobId,
          targetType: input.targetType,
          targetId: input.targetId,
          category: input.category,
          artworkPackageId: input.artworkPackageId,
          printProfileId: input.printProfileId,
          placement: input.placement,
          colorHex: color.colorHex,
          view,
          xOffsetPx: input.xOffsetPx,
          yOffsetPx: input.yOffsetPx,
          scale: input.scale,
        });
        if (!firstStudioAsset) {
          firstStudioAsset = {
            id: res.mockupAssetId,
            colorHex: color.colorHex,
            view,
          };
        }
        items.push({
          kind: 'STUDIO_2D',
          colorHex: color.colorHex,
          view,
          scenePreset: null,
          outcome: 'CREATED',
          mockupAssetId: res.mockupAssetId,
          errorCode: null,
          errorMessage: null,
        });
      } catch (err) {
        items.push({
          kind: 'STUDIO_2D',
          colorHex: color.colorHex,
          view,
          scenePreset: null,
          outcome: 'FAILED',
          mockupAssetId: null,
          errorCode: 'STUDIO_RENDER_ERROR',
          errorMessage: err instanceof Error ? err.message : 'Failed to render studio composite.',
        });
      }
    }
  }

  const aiScenes = input.aiScenePresets.slice(0, 4);
  for (const preset of aiScenes) {
    if (!firstStudioAsset) {
      items.push({
        kind: 'AI_LIFESTYLE',
        colorHex: input.colors[0]?.colorHex ?? '#FFFFFF',
        view: input.views[0] ?? 'front',
        scenePreset: preset,
        outcome: 'FAILED',
        mockupAssetId: null,
        errorCode: 'MISSING_STUDIO_REFERENCE',
        errorMessage: 'Cannot generate AI lifestyle scene without a studio composite.',
      });
      continue;
    }

    try {
      const res = await generateAiLifestyleScene({
        jobId: input.jobId,
        targetType: input.targetType,
        targetId: input.targetId,
        category: input.category,
        artworkPackageId: input.artworkPackageId,
        referenceMockupAssetId: firstStudioAsset.id,
        colorHex: firstStudioAsset.colorHex,
        view: firstStudioAsset.view,
        scenePreset: preset,
      });
      items.push({
        kind: 'AI_LIFESTYLE',
        colorHex: firstStudioAsset.colorHex,
        view: firstStudioAsset.view,
        scenePreset: preset,
        outcome: 'CREATED',
        mockupAssetId: res.mockupAssetId,
        errorCode: null,
        errorMessage: null,
      });
    } catch (err) {
      items.push({
        kind: 'AI_LIFESTYLE',
        colorHex: firstStudioAsset.colorHex,
        view: firstStudioAsset.view,
        scenePreset: preset,
        outcome: 'FAILED',
        mockupAssetId: null,
        errorCode: 'AI_SCENE_ERROR',
        errorMessage: err instanceof Error ? err.message : 'AI lifestyle generation failed.',
      });
    }
  }

  currentStatus = deriveStatus(items);
  await recordMockupJobState({
    jobId: input.jobId,
    status: currentStatus,
    items,
  });

  return {
    jobId: input.jobId,
    status: currentStatus,
    items,
  };
}

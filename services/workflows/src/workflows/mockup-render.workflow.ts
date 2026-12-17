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

  const studioByColorKey = new Map<
    string,
    {
      id: string;
      colorHex: string;
      colorName?: string;
      colorSlug?: string;
      textilePattern?: NonNullable<MockupRenderWorkflowInput['colors'][number]['textilePattern']>;
      patternSubtype?: NonNullable<MockupRenderWorkflowInput['colors'][number]['patternSubtype']>;
      contrastSpec?: NonNullable<MockupRenderWorkflowInput['colors'][number]['contrastSpec']>;
      view: string;
    }
  >();
  let firstStudioAsset: {
    id: string;
    colorHex: string;
    colorName?: string;
    colorSlug?: string;
    textilePattern?: NonNullable<MockupRenderWorkflowInput['colors'][number]['textilePattern']>;
    patternSubtype?: NonNullable<MockupRenderWorkflowInput['colors'][number]['patternSubtype']>;
    contrastSpec?: NonNullable<MockupRenderWorkflowInput['colors'][number]['contrastSpec']>;
    view: string;
  } | null = null;

  for (const color of input.colors) {
    for (const view of input.views) {
      try {
        const res = await renderStudioComposite({
          jobId: input.jobId,
          targetType: input.targetType,
          targetId: input.targetId,
          category: input.category,
          ...(input.blankFamilyKey !== undefined
            ? { blankFamilyKey: input.blankFamilyKey }
            : {}),
          artworkPackageId: input.artworkPackageId,
          printProfileId: input.printProfileId,
          placement: input.placement,
          colorHex: color.colorHex,
          ...(color.colorName !== undefined ? { colorName: color.colorName } : {}),
          ...(color.colorSlug !== undefined ? { colorSlug: color.colorSlug } : {}),
          ...(color.textilePattern !== undefined ? { textilePattern: color.textilePattern } : {}),
          ...(color.patternSubtype !== undefined ? { patternSubtype: color.patternSubtype } : {}),
          ...(color.contrastSpec !== undefined ? { contrastSpec: color.contrastSpec } : {}),
          view,
          xOffsetPx: input.xOffsetPx,
          yOffsetPx: input.yOffsetPx,
          scale: input.scale,
          ...(input.referencePhotoIds !== undefined
            ? { referencePhotoIds: input.referencePhotoIds }
            : {}),
          ...(input.printSpecIds !== undefined ? { printSpecIds: input.printSpecIds } : {}),
          ...(input.placementNotes !== undefined
            ? { placementNotes: input.placementNotes }
            : {}),
          ...(input.widthInches !== undefined ? { widthInches: input.widthInches } : {}),
          ...(input.heightInches !== undefined ? { heightInches: input.heightInches } : {}),
          ...(input.useGuidedAi !== undefined ? { useGuidedAi: input.useGuidedAi } : {}),
          ...(input.specProvenance !== undefined ? { specProvenance: input.specProvenance } : {}),
          ...(input.visualCalibration !== undefined
            ? { visualCalibration: input.visualCalibration }
            : {}),
        });
        const assetInfo = {
          id: res.mockupAssetId,
          colorHex: color.colorHex,
          ...(color.colorName !== undefined ? { colorName: color.colorName } : {}),
          ...(color.colorSlug !== undefined ? { colorSlug: color.colorSlug } : {}),
          ...(color.textilePattern !== undefined ? { textilePattern: color.textilePattern } : {}),
          ...(color.patternSubtype !== undefined ? { patternSubtype: color.patternSubtype } : {}),
          ...(color.contrastSpec !== undefined ? { contrastSpec: color.contrastSpec } : {}),
          view,
        };
        if (!firstStudioAsset) {
          firstStudioAsset = assetInfo;
        }
        const slugKey = color.colorSlug?.trim().toLowerCase();
        const hexKey = color.colorHex.toLowerCase();
        if (slugKey && !studioByColorKey.has(slugKey)) {
          studioByColorKey.set(slugKey, assetInfo);
        }
        if (!studioByColorKey.has(hexKey)) {
          studioByColorKey.set(hexKey, assetInfo);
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
  const heroTargets =
    input.aiHeroColors && input.aiHeroColors.length > 0
      ? input.aiHeroColors
          .map((key) => studioByColorKey.get(key.trim().toLowerCase()))
          .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined)
      : firstStudioAsset
        ? [firstStudioAsset]
        : [];

  const aiPairs: Array<{
    target: NonNullable<typeof firstStudioAsset>;
    preset: MockupRenderWorkflowInput['aiScenePresets'][number];
  }> = [];
  for (const target of heroTargets) {
    for (const preset of aiScenes) {
      if (aiPairs.length >= 4) break;
      aiPairs.push({ target, preset });
    }
    if (aiPairs.length >= 4) break;
  }

  if (aiPairs.length === 0 && aiScenes.length > 0) {
    for (const preset of aiScenes) {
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
    }
  }

  for (const { target, preset } of aiPairs) {
    try {
      const res = await generateAiLifestyleScene({
        jobId: input.jobId,
        targetType: input.targetType,
        targetId: input.targetId,
        category: input.category,
        ...(input.blankFamilyKey !== undefined
          ? { blankFamilyKey: input.blankFamilyKey }
          : {}),
        artworkPackageId: input.artworkPackageId,
        referenceMockupAssetId: target.id,
        colorHex: target.colorHex,
        ...(target.colorName !== undefined ? { colorName: target.colorName } : {}),
        ...(target.colorSlug !== undefined ? { colorSlug: target.colorSlug } : {}),
        ...(target.textilePattern !== undefined ? { textilePattern: target.textilePattern } : {}),
        ...(target.patternSubtype !== undefined ? { patternSubtype: target.patternSubtype } : {}),
        ...(target.contrastSpec !== undefined ? { contrastSpec: target.contrastSpec } : {}),
        view: target.view,
        scenePreset: preset,
        ...(input.referencePhotoIds !== undefined
          ? { referencePhotoIds: input.referencePhotoIds }
          : {}),
        ...(input.printSpecIds !== undefined ? { printSpecIds: input.printSpecIds } : {}),
        ...(input.placementNotes !== undefined
          ? { placementNotes: input.placementNotes }
          : {}),
        ...(input.widthInches !== undefined ? { widthInches: input.widthInches } : {}),
        ...(input.heightInches !== undefined ? { heightInches: input.heightInches } : {}),
        ...(input.specProvenance !== undefined ? { specProvenance: input.specProvenance } : {}),
        ...(input.visualCalibration !== undefined
          ? { visualCalibration: input.visualCalibration }
          : {}),
      });
      items.push({
        kind: 'AI_LIFESTYLE',
        colorHex: target.colorHex,
        view: target.view,
        scenePreset: preset,
        outcome: 'CREATED',
        mockupAssetId: res.mockupAssetId,
        errorCode: null,
        errorMessage: null,
      });
    } catch (err) {
      items.push({
        kind: 'AI_LIFESTYLE',
        colorHex: target.colorHex,
        view: target.view,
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

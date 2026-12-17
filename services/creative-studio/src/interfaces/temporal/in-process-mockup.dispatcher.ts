import type {
  CreativeStudioActivities,
  MockupRenderItemOutcome,
  MockupRenderWorkflowInput,
} from '@cilqe/temporal-contracts';
import { deriveMockupJobStatus } from '../../domain/entities/mockup-render-job.js';
import type { MockupJobDispatcherPort } from '../../domain/ports/mockup-job.dispatcher.js';

export class InProcessMockupDispatcher implements MockupJobDispatcherPort {
  public constructor(private readonly activities: CreativeStudioActivities) {}

  public async startMockupRender(
    _workflowId: string,
    input: MockupRenderWorkflowInput,
  ): Promise<void> {
    const items: MockupRenderItemOutcome[] = [];
    await this.activities.recordMockupJobState({
      jobId: input.jobId,
      status: 'RUNNING',
      items: [],
    });

    const studioByColorHex = new Map<
      string,
      {
        id: string;
        colorHex: string;
        colorName?: string;
        textilePattern?: NonNullable<MockupRenderWorkflowInput['colors'][number]['textilePattern']>;
        view: string;
      }
    >();
    let firstStudioAsset: {
      id: string;
      colorHex: string;
      colorName?: string;
      textilePattern?: NonNullable<MockupRenderWorkflowInput['colors'][number]['textilePattern']>;
      view: string;
    } | null = null;

    for (const color of input.colors) {
      for (const view of input.views) {
        try {
          const rendered = await this.activities.renderStudioComposite({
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
            ...(color.textilePattern !== undefined
              ? { textilePattern: color.textilePattern }
              : {}),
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
            id: rendered.mockupAssetId,
            colorHex: color.colorHex,
            ...(color.colorName !== undefined ? { colorName: color.colorName } : {}),
            ...(color.textilePattern !== undefined
              ? { textilePattern: color.textilePattern }
              : {}),
            view,
          };
          if (!firstStudioAsset) {
            firstStudioAsset = assetInfo;
          }
          const hexKey = color.colorHex.toLowerCase();
          if (!studioByColorHex.has(hexKey)) {
            studioByColorHex.set(hexKey, assetInfo);
          }
          items.push({
            kind: 'STUDIO_2D',
            colorHex: color.colorHex,
            view,
            scenePreset: null,
            outcome: 'CREATED',
            mockupAssetId: rendered.mockupAssetId,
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
            errorMessage: err instanceof Error ? err.message : 'Failed to render studio mockup.',
          });
        }
      }
    }

    const heroTargets =
      input.aiHeroColors && input.aiHeroColors.length > 0
        ? input.aiHeroColors
            .map((hex) => studioByColorHex.get(hex.toLowerCase()))
            .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined)
        : firstStudioAsset
          ? [firstStudioAsset]
          : [];

    const aiPairs: Array<{
      target: NonNullable<typeof firstStudioAsset>;
      preset: MockupRenderWorkflowInput['aiScenePresets'][number];
    }> = [];
    for (const target of heroTargets) {
      for (const preset of input.aiScenePresets) {
        if (aiPairs.length >= 4) break;
        aiPairs.push({ target, preset });
      }
      if (aiPairs.length >= 4) break;
    }

    if (aiPairs.length === 0 && input.aiScenePresets.length > 0) {
      for (const preset of input.aiScenePresets.slice(0, 4)) {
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
        const ai = await this.activities.generateAiLifestyleScene({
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
          ...(target.textilePattern !== undefined
            ? { textilePattern: target.textilePattern }
            : {}),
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
          mockupAssetId: ai.mockupAssetId,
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

    const finalStatus = deriveMockupJobStatus(items);
    await this.activities.recordMockupJobState({
      jobId: input.jobId,
      status: finalStatus,
      items,
    });
  }
}

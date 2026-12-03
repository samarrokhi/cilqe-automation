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

    let firstStudioAsset: { id: string; colorHex: string; view: string } | null = null;

    for (const color of input.colors) {
      for (const view of input.views) {
        try {
          const rendered = await this.activities.renderStudioComposite({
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
              id: rendered.mockupAssetId,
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

    for (const preset of input.aiScenePresets) {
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
        const ai = await this.activities.generateAiLifestyleScene({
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
          mockupAssetId: ai.mockupAssetId,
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

    const finalStatus = deriveMockupJobStatus(items);
    await this.activities.recordMockupJobState({
      jobId: input.jobId,
      status: finalStatus,
      items,
    });
  }
}

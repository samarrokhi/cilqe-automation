import type { MockupAssetDto } from '@cilqe/generated-types';
import type { CreativeStudioActivities } from '@cilqe/temporal-contracts';
import { resolveStudioBlankBase } from '../../domain/entities/studio-blank-base.js';
import type { AiMockupGeneratorPort } from '../../domain/ports/ai-mockup-generator.port.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { MockupCompositorPort } from '../../domain/ports/mockup-compositor.port.js';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';

export interface CreativeRenderActivitiesDeps {
  readonly artworkRepository: ArtworkPackageRepository;
  readonly mockupRepository: MockupRepository;
  readonly objectStorage: ObjectStoragePort;
  readonly compositor: MockupCompositorPort;
  readonly aiGenerator: AiMockupGeneratorPort;
}

export function createCreativeStudioActivities(
  deps: CreativeRenderActivitiesDeps,
): CreativeStudioActivities {
  return {
    async renderStudioComposite(input) {
      const artwork = await deps.artworkRepository.findById(input.artworkPackageId);
      if (!artwork) {
        throw new Error(`ArtworkPackage ${input.artworkPackageId} not found.`);
      }
      const storedArtwork = await deps.objectStorage.getObject(artwork.storageKey);
      if (!storedArtwork) {
        throw new Error(`Stored artwork object ${artwork.storageKey} missing.`);
      }

      const studioBase = resolveStudioBlankBase(input.category, input.view);
      const rendered = await deps.compositor.renderStudioComposite({
        studioBase,
        colorHex: input.colorHex,
        artworkBytes: storedArtwork.body,
        xOffsetPx: input.xOffsetPx,
        yOffsetPx: input.yOffsetPx,
        scale: input.scale,
      });

      const storageKey = `mockups/${rendered.contentHash}.webp`;
      await deps.objectStorage.putObjectIfAbsent({
        key: storageKey,
        body: rendered.bytes,
        contentType: rendered.mimeType,
      });

      const assetId = globalThis.crypto.randomUUID();
      const asset: MockupAssetDto = {
        id: assetId,
        jobId: input.jobId,
        kind: 'STUDIO_2D',
        scenePreset: null,
        colorHex: input.colorHex,
        view: studioBase.view,
        contentHash: rendered.contentHash,
        storageKey,
        mimeType: rendered.mimeType,
        widthPx: rendered.widthPx,
        heightPx: rendered.heightPx,
        offerId: input.targetType === 'OFFER' ? input.targetId : null,
        bundleItemId: input.targetType === 'BUNDLE_ITEM' ? input.targetId : null,
        artworkPackageId: input.artworkPackageId,
        createdAt: new Date().toISOString(),
      };
      await deps.mockupRepository.saveMockupAsset(asset);
      return { mockupAssetId: assetId };
    },

    async generateAiLifestyleScene(input) {
      const refMockup = await deps.mockupRepository.findMockupById(input.referenceMockupAssetId);
      if (!refMockup) {
        throw new Error(`Reference MockupAsset ${input.referenceMockupAssetId} not found.`);
      }
      const refBinary = await deps.objectStorage.getObject(refMockup.storageKey);
      if (!refBinary) {
        throw new Error(`Reference binary ${refMockup.storageKey} missing.`);
      }

      const rendered = await deps.aiGenerator.generateLifestyleScene({
        category: input.category,
        colorHex: input.colorHex,
        view: input.view,
        scenePreset: input.scenePreset,
        studioCompositeBytes: refBinary.body,
      });

      const storageKey = `mockups/${rendered.contentHash}.webp`;
      await deps.objectStorage.putObjectIfAbsent({
        key: storageKey,
        body: rendered.bytes,
        contentType: rendered.mimeType,
      });

      const assetId = globalThis.crypto.randomUUID();
      const asset: MockupAssetDto = {
        id: assetId,
        jobId: input.jobId,
        kind: 'AI_LIFESTYLE',
        scenePreset: input.scenePreset,
        colorHex: input.colorHex,
        view: input.view,
        contentHash: rendered.contentHash,
        storageKey,
        mimeType: rendered.mimeType,
        widthPx: rendered.widthPx,
        heightPx: rendered.heightPx,
        offerId: input.targetType === 'OFFER' ? input.targetId : null,
        bundleItemId: input.targetType === 'BUNDLE_ITEM' ? input.targetId : null,
        artworkPackageId: input.artworkPackageId,
        createdAt: new Date().toISOString(),
      };
      await deps.mockupRepository.saveMockupAsset(asset);
      return { mockupAssetId: assetId };
    },

    async recordMockupJobState(input) {
      await deps.mockupRepository.updateJobState(input.jobId, input.status, input.items);
    },
  };
}

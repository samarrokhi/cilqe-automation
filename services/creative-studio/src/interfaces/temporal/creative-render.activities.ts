import type { MockupAssetDto, PrintPlacement, PrintSpecDocumentDto } from '@cilqe/generated-types';
import type { CreativeStudioActivities } from '@cilqe/temporal-contracts';
import {
  resolveStudioBlankBase,
  resolveStudioBlankBaseFromPool,
} from '../../domain/entities/studio-blank-base.js';
import type {
  AiMockupGeneratorPort,
  GuidedPrintGuideInput,
  GuidedReferenceImageInput,
} from '../../domain/ports/ai-mockup-generator.port.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { MockupCompositorPort } from '../../domain/ports/mockup-compositor.port.js';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';

export interface CreativeRenderActivitiesDeps {
  readonly artworkRepository: ArtworkPackageRepository;
  readonly mockupRepository: MockupRepository;
  readonly objectStorage: ObjectStoragePort;
  readonly compositor: MockupCompositorPort;
  readonly aiGenerator: AiMockupGeneratorPort;
  readonly studioBlankBaseRepository?: StudioBlankBaseRepository;
  readonly referencePhotoRepository?: ProductReferencePhotoRepository;
  readonly printSpecRepository?: PrintSpecDocumentRepository;
}

function summarizePrintSpec(doc: PrintSpecDocumentDto): string {
  const areaText = doc.detectedAreas
    .map(
      (a) =>
        `${a.label ?? a.placement}: ${a.widthInches}x${a.heightInches} in (${a.widthCm}x${a.heightCm} cm @ ${a.minDpi} DPI)`,
    )
    .join('; ');
  const notesText = doc.parserNotes.slice(0, 2).join(' | ');
  return [areaText, notesText].filter(Boolean).join(' — ') || doc.sourceFilename;
}

async function loadGuidedContext(
  deps: CreativeRenderActivitiesDeps,
  params: {
    view: string;
    placement: PrintPlacement;
    blankFamilyKey?: string;
    referencePhotoIds?: readonly string[];
    printSpecIds?: readonly string[];
  },
): Promise<{
  referencePhotos: GuidedReferenceImageInput[];
  printGuides: GuidedPrintGuideInput[];
  widthInches?: number;
  heightInches?: number;
}> {
  if (!deps.referencePhotoRepository) {
    return { referencePhotos: [], printGuides: [] };
  }

  let photoRecords =
    params.referencePhotoIds && params.referencePhotoIds.length > 0
      ? await deps.referencePhotoRepository.list({ ids: params.referencePhotoIds })
      : params.blankFamilyKey
        ? await deps.referencePhotoRepository.list({ blankFamilyKey: params.blankFamilyKey })
        : [];

  const targetView = params.view.trim().toLowerCase();
  photoRecords = [...photoRecords].sort((a, b) => {
    const aMatch = a.view.toLowerCase() === targetView ? 0 : 1;
    const bMatch = b.view.toLowerCase() === targetView ? 0 : 1;
    return aMatch - bMatch;
  });

  const referencePhotos: GuidedReferenceImageInput[] = [];
  for (const photo of photoRecords) {
    const obj = await deps.objectStorage.getObject(photo.storageKey);
    if (!obj) continue;
    referencePhotos.push({
      bytes: obj.body,
      mimeType: photo.mimeType,
      view: photo.view,
      label: photo.label,
      notes: photo.notes ?? null,
    });
  }

  const printGuides: GuidedPrintGuideInput[] = [];
  let widthInches: number | undefined;
  let heightInches: number | undefined;

  if (deps.printSpecRepository && params.printSpecIds && params.printSpecIds.length > 0) {
    for (const specId of [...new Set(params.printSpecIds)]) {
      const record = await deps.printSpecRepository.findRecordById(specId);
      if (!record) continue;
      const sourceObj = await deps.objectStorage.getObject(record.sourceStorageKey);
      const previewObj = await deps.objectStorage.getObject(record.dto.previewStorageKey);
      const bytes = sourceObj?.body ?? previewObj?.body;
      if (!bytes) continue;
      if (widthInches === undefined && record.dto.detectedAreas.length > 0) {
        const matched =
          record.dto.detectedAreas.find((a) => a.placement === params.placement) ??
          record.dto.detectedAreas[0]!;
        widthInches = matched.widthInches;
        heightInches = matched.heightInches;
      }
      printGuides.push({
        bytes,
        mimeType: sourceObj ? record.dto.sourceMimeType : 'image/png',
        ...(previewObj ? { previewPngBytes: previewObj.body } : {}),
        filename: record.dto.sourceFilename,
        summary: summarizePrintSpec(record.dto),
      });
    }
  }

  return {
    referencePhotos,
    printGuides,
    ...(widthInches !== undefined ? { widthInches } : {}),
    ...(heightInches !== undefined ? { heightInches } : {}),
  };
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

      const calibratedBases = deps.studioBlankBaseRepository
        ? await deps.studioBlankBaseRepository.list({
            ...(input.blankFamilyKey ? { blankFamilyKey: input.blankFamilyKey } : {}),
            activeOnly: true,
          })
        : [];
      const resolvedResult =
        calibratedBases.length > 0 || input.blankFamilyKey
          ? resolveStudioBlankBaseFromPool(
              {
                category: input.category,
                view: input.view,
                ...(input.blankFamilyKey !== undefined
                  ? { blankFamilyKey: input.blankFamilyKey }
                  : {}),
                ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
                ...(input.colorSlug !== undefined ? { colorSlug: input.colorSlug } : {}),
                ...(input.textilePattern !== undefined
                  ? { textilePattern: input.textilePattern }
                  : {}),
              },
              calibratedBases,
            )
          : null;
      const hasCalibratedDbBase = Boolean(
        resolvedResult && resolvedResult.base.tintMode !== 'SVG',
      );

      const guidedCtx = await loadGuidedContext(deps, {
        view: input.view,
        placement: input.placement,
        ...(input.blankFamilyKey !== undefined ? { blankFamilyKey: input.blankFamilyKey } : {}),
        ...(input.referencePhotoIds !== undefined
          ? { referencePhotoIds: input.referencePhotoIds }
          : {}),
        ...(input.printSpecIds !== undefined ? { printSpecIds: input.printSpecIds } : {}),
      });

      const useGuidedPath =
        guidedCtx.referencePhotos.length > 0 &&
        (input.useGuidedAi === true || !hasCalibratedDbBase);

      let rendered;
      let resolvedView = input.view;
      if (useGuidedPath) {
        const effWidth = input.widthInches ?? guidedCtx.widthInches;
        const effHeight = input.heightInches ?? guidedCtx.heightInches;
        rendered = await deps.aiGenerator.generateGuidedMockup({
          category: input.category,
          view: input.view,
          placement: input.placement,
          artworkBytes: storedArtwork.body,
          artworkMimeType: artwork.mimeType,
          referencePhotos: guidedCtx.referencePhotos,
          printGuides: guidedCtx.printGuides,
          ...(effWidth !== undefined ? { widthInches: effWidth } : {}),
          ...(effHeight !== undefined ? { heightInches: effHeight } : {}),
          ...(input.placementNotes !== undefined ? { placementNotes: input.placementNotes } : {}),
          colorHex: input.colorHex,
          ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
          ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
          scenePreset: null,
        });
      } else {
        const studioBase = resolvedResult
          ? resolvedResult.base
          : resolveStudioBlankBase(input.category, input.view);
        resolvedView = studioBase.view;
        const effectivePattern = input.textilePattern ?? resolvedResult?.inferredPattern;
        const effWidth = input.widthInches ?? guidedCtx.widthInches;
        const effHeight = input.heightInches ?? guidedCtx.heightInches;
        rendered = await deps.compositor.renderStudioComposite({
          studioBase,
          colorHex: input.colorHex,
          ...(effectivePattern !== undefined ? { textilePattern: effectivePattern } : {}),
          artworkBytes: storedArtwork.body,
          xOffsetPx: input.xOffsetPx,
          yOffsetPx: input.yOffsetPx,
          scale: input.scale,
          ...(effWidth !== undefined ? { widthInches: effWidth } : {}),
          ...(effHeight !== undefined ? { heightInches: effHeight } : {}),
        });
      }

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
        view: resolvedView,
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

      const artwork = await deps.artworkRepository.findById(input.artworkPackageId);
      const artworkBinary = artwork
        ? await deps.objectStorage.getObject(artwork.storageKey)
        : null;

      const guidedCtx = await loadGuidedContext(deps, {
        view: input.view,
        placement: input.view.toLowerCase() === 'back' ? 'back' : 'default',
        ...(input.blankFamilyKey !== undefined ? { blankFamilyKey: input.blankFamilyKey } : {}),
        ...(input.referencePhotoIds !== undefined
          ? { referencePhotoIds: input.referencePhotoIds }
          : {}),
        ...(input.printSpecIds !== undefined ? { printSpecIds: input.printSpecIds } : {}),
      });

      const rendered =
        guidedCtx.referencePhotos.length > 0 && artwork && artworkBinary
          ? await deps.aiGenerator.generateGuidedMockup({
              category: input.category,
              view: input.view,
              placement: input.view.toLowerCase() === 'back' ? 'back' : 'default',
              artworkBytes: artworkBinary.body,
              artworkMimeType: artwork.mimeType,
              referencePhotos: guidedCtx.referencePhotos,
              printGuides: guidedCtx.printGuides,
              ...(input.widthInches !== undefined
                ? { widthInches: input.widthInches }
                : guidedCtx.widthInches !== undefined
                  ? { widthInches: guidedCtx.widthInches }
                  : {}),
              ...(input.heightInches !== undefined
                ? { heightInches: input.heightInches }
                : guidedCtx.heightInches !== undefined
                  ? { heightInches: guidedCtx.heightInches }
                  : {}),
              ...(input.placementNotes !== undefined
                ? { placementNotes: input.placementNotes }
                : {}),
              colorHex: input.colorHex,
              ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
              ...(input.textilePattern !== undefined
                ? { textilePattern: input.textilePattern }
                : {}),
              scenePreset: input.scenePreset,
            })
          : await deps.aiGenerator.generateLifestyleScene({
              category: input.category,
              colorHex: input.colorHex,
              ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
              ...(input.textilePattern !== undefined
                ? { textilePattern: input.textilePattern }
                : {}),
              view: input.view,
              scenePreset: input.scenePreset,
              studioCompositeBytes: refBinary.body,
              ...(artwork && artworkBinary
                ? {
                    artworkBytes: artworkBinary.body,
                    artworkMimeType: artwork.mimeType,
                  }
                : {}),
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

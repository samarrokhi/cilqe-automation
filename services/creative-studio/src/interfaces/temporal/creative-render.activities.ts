import { normalizeColorSlug } from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  ColorwayContrastSpecDto,
  MockupAssetDto,
  PatternSubtype,
  PrintPlacement,
  PrintSpecDocumentDto,
  PrintZoneVisualCalibrationDto,
  ProductReferencePhotoDto,
  TextilePattern,
} from '@cilqe/generated-types';
import type { CreativeStudioActivities, PrintZoneVisualCalibration } from '@cilqe/temporal-contracts';
import {
  type GuidedColorResolutionMode,
  resolveGuidedReferencePhotos,
} from '../../domain/entities/product-reference-photo.js';
import {
  resolveStudioBlankBase,
  resolveStudioBlankBaseFromPool,
} from '../../domain/entities/studio-blank-base.js';
import type {
  AiMockupGeneratorPort,
  GuidedPatternSwatchInput,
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
import type { SyntheticGuideRendererPort } from '../../domain/ports/synthetic-guide-renderer.port.js';

export interface CreativeRenderActivitiesDeps {
  readonly artworkRepository: ArtworkPackageRepository;
  readonly mockupRepository: MockupRepository;
  readonly objectStorage: ObjectStoragePort;
  readonly compositor: MockupCompositorPort;
  readonly aiGenerator: AiMockupGeneratorPort;
  readonly studioBlankBaseRepository?: StudioBlankBaseRepository;
  readonly referencePhotoRepository?: ProductReferencePhotoRepository;
  readonly printSpecRepository?: PrintSpecDocumentRepository;
  readonly syntheticGuideRenderer?: SyntheticGuideRendererPort;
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
    colorSlug?: string;
    colorName?: string;
    colorHex?: string;
    textilePattern?: TextilePattern;
    patternSubtype?: PatternSubtype;
    contrastSpec?: ColorwayContrastSpecDto;
  },
): Promise<{
  referencePhotos: GuidedReferenceImageInput[];
  patternSwatch: GuidedPatternSwatchInput | null;
  skipRecolor: boolean;
  resolutionMode: GuidedColorResolutionMode;
  printGuides: GuidedPrintGuideInput[];
  widthInches?: number;
  heightInches?: number;
}> {
  if (!deps.referencePhotoRepository) {
    return {
      referencePhotos: [],
      patternSwatch: null,
      skipRecolor: false,
      resolutionMode: 'ORIGINAL',
      printGuides: [],
    };
  }

  const candidateById = new Map<string, ProductReferencePhotoDto>();
  if (params.referencePhotoIds && params.referencePhotoIds.length > 0) {
    const listed = await deps.referencePhotoRepository.list({ ids: params.referencePhotoIds });
    for (const p of listed) candidateById.set(p.id, p);
  }
  if (params.blankFamilyKey) {
    const familyPhotos = await deps.referencePhotoRepository.list({
      blankFamilyKey: params.blankFamilyKey,
    });
    for (const p of familyPhotos) {
      if (!candidateById.has(p.id)) candidateById.set(p.id, p);
    }
  }

  const targetSlug = normalizeColorSlug(params.colorName, params.colorSlug);
  const resolvedRefs = resolveGuidedReferencePhotos({
    photos: [...candidateById.values()],
    view: params.view,
    ...(targetSlug !== undefined ? { colorSlug: targetSlug } : {}),
    ...(params.colorHex !== undefined ? { colorHex: params.colorHex } : {}),
    ...(params.colorName !== undefined ? { colorName: params.colorName } : {}),
    ...(params.textilePattern !== undefined ? { textilePattern: params.textilePattern } : {}),
    ...(params.patternSubtype !== undefined ? { patternSubtype: params.patternSubtype } : {}),
    ...(params.contrastSpec !== undefined ? { contrastSpec: params.contrastSpec } : {}),
  });

  const referencePhotos: GuidedReferenceImageInput[] = [];
  for (const photo of resolvedRefs.basePhotos) {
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

  let patternSwatch: GuidedPatternSwatchInput | null = null;
  if (resolvedRefs.swatchPhoto) {
    const swatchObj = await deps.objectStorage.getObject(resolvedRefs.swatchPhoto.storageKey);
    if (swatchObj) {
      patternSwatch = {
        bytes: swatchObj.body,
        mimeType: resolvedRefs.swatchPhoto.mimeType,
        label: resolvedRefs.swatchPhoto.label,
      };
    }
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
    patternSwatch,
    skipRecolor: resolvedRefs.skipRecolor,
    resolutionMode: resolvedRefs.mode,
    printGuides,
    ...(widthInches !== undefined ? { widthInches } : {}),
    ...(heightInches !== undefined ? { heightInches } : {}),
  };
}

function toVisualCalibrationDto(
  cal: PrintZoneVisualCalibration | null | undefined,
): PrintZoneVisualCalibrationDto | null | undefined {
  if (cal === undefined || cal === null) return cal;
  return {
    referencePhotoId: cal.referencePhotoId,
    region: {
      xNorm: cal.region.xNorm,
      yNorm: cal.region.yNorm,
      widthNorm: cal.region.widthNorm,
      heightNorm: cal.region.heightNorm,
      ...(cal.region.rotationDeg !== undefined ? { rotationDeg: cal.region.rotationDeg } : {}),
      anchorMode: cal.region.anchorMode,
    },
    ...(cal.exclusionZones !== undefined
      ? {
          exclusionZones: cal.exclusionZones.slice(0, 8).map((z) => ({
            kind: z.kind,
            ...(z.label !== undefined ? { label: z.label } : {}),
            xNorm: z.xNorm,
            yNorm: z.yNorm,
            widthNorm: z.widthNorm,
            heightNorm: z.heightNorm,
          })) as NonNullable<PrintZoneVisualCalibrationDto['exclusionZones']>,
        }
      : {}),
    updatedAt: cal.updatedAt,
  };
}

async function maybeAppendSyntheticGuide(
  deps: CreativeRenderActivitiesDeps,
  params: {
    readonly existingGuides: readonly GuidedPrintGuideInput[];
    readonly referencePhotos: readonly GuidedReferenceImageInput[];
    readonly category: BlankCategory;
    readonly placement: PrintPlacement;
    readonly visualCalibration?: PrintZoneVisualCalibrationDto | null | undefined;
    readonly widthInches?: number | undefined;
    readonly heightInches?: number | undefined;
  },
): Promise<GuidedPrintGuideInput[]> {
  const result = [...params.existingGuides];
  if (result.length > 0 || !params.visualCalibration || !deps.syntheticGuideRenderer) {
    return result;
  }

  let targetPhotoBytes: Uint8Array | undefined;
  const targetRefId = params.visualCalibration.referencePhotoId.trim();
  if (deps.referencePhotoRepository && targetRefId) {
    const targetDto = await deps.referencePhotoRepository.findById(targetRefId);
    if (targetDto) {
      const obj = await deps.objectStorage.getObject(targetDto.storageKey);
      if (obj) targetPhotoBytes = obj.body;
    }
  }
  if (!targetPhotoBytes) {
    targetPhotoBytes = params.referencePhotos[0]?.bytes;
  }
  if (!targetPhotoBytes) {
    return result;
  }

  const synthetic = await deps.syntheticGuideRenderer.renderSyntheticGuide({
    referencePhotoBytes: targetPhotoBytes,
    category: params.category,
    placement: params.placement,
    visualCalibration: params.visualCalibration,
    ...(params.widthInches !== undefined ? { widthInches: params.widthInches } : {}),
    ...(params.heightInches !== undefined ? { heightInches: params.heightInches } : {}),
  });
  result.push({
    bytes: synthetic.pngBytes,
    mimeType: 'image/png',
    previewPngBytes: synthetic.pngBytes,
    filename: 'synthetic-visual-guide.png',
    summary: synthetic.summary,
    isSynthetic: true,
  });
  return result;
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
        ...(input.colorSlug !== undefined ? { colorSlug: input.colorSlug } : {}),
        ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
        colorHex: input.colorHex,
        ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
        ...(input.patternSubtype !== undefined ? { patternSubtype: input.patternSubtype } : {}),
        ...(input.contrastSpec !== undefined ? { contrastSpec: input.contrastSpec } : {}),
      });

      const useGuidedPath =
        guidedCtx.referencePhotos.length > 0 &&
        (input.useGuidedAi === true || !hasCalibratedDbBase);

      let rendered;
      let resolvedView = input.view;
      if (useGuidedPath) {
        const effWidth = input.widthInches ?? guidedCtx.widthInches;
        const effHeight = input.heightInches ?? guidedCtx.heightInches;
        const visualCalibration = toVisualCalibrationDto(input.visualCalibration);
        const printGuides = await maybeAppendSyntheticGuide(deps, {
          existingGuides: guidedCtx.printGuides,
          referencePhotos: guidedCtx.referencePhotos,
          category: input.category,
          placement: input.placement,
          visualCalibration,
          widthInches: effWidth,
          heightInches: effHeight,
        });
        rendered = await deps.aiGenerator.generateGuidedMockup({
          category: input.category,
          view: input.view,
          placement: input.placement,
          artworkBytes: storedArtwork.body,
          artworkMimeType: artwork.mimeType,
          referencePhotos: guidedCtx.referencePhotos,
          printGuides,
          ...(effWidth !== undefined ? { widthInches: effWidth } : {}),
          ...(effHeight !== undefined ? { heightInches: effHeight } : {}),
          ...(input.placementNotes !== undefined ? { placementNotes: input.placementNotes } : {}),
          colorHex: input.colorHex,
          ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
          ...(input.colorSlug !== undefined ? { colorSlug: input.colorSlug } : {}),
          ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
          ...(input.patternSubtype !== undefined ? { patternSubtype: input.patternSubtype } : {}),
          ...(input.contrastSpec !== undefined ? { contrastSpec: input.contrastSpec } : {}),
          patternSwatch: guidedCtx.patternSwatch,
          skipRecolor: guidedCtx.skipRecolor,
          resolutionMode: guidedCtx.resolutionMode,
          ...(input.specProvenance !== undefined ? { specProvenance: input.specProvenance } : {}),
          ...(visualCalibration !== undefined ? { visualCalibration } : {}),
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

        const viewLower = resolvedView.toLowerCase();
        const lightingSourceBase =
          studioBase.tintMode === 'NONE' && effectivePattern === 'PATTERNED'
            ? (calibratedBases.find(
                (b) =>
                  b.id !== studioBase.id &&
                  b.isActive !== false &&
                  b.view.toLowerCase() === viewLower &&
                  b.tintMode === 'RECOLOR' &&
                  b.textilePattern === 'SOLID',
              ) ??
              calibratedBases.find(
                (b) =>
                  b.id !== studioBase.id &&
                  b.isActive !== false &&
                  b.view.toLowerCase() === viewLower &&
                  b.tintMode === 'RECOLOR',
              ))
            : undefined;

        rendered = await deps.compositor.renderStudioComposite({
          studioBase,
          ...(lightingSourceBase ? { lightingSourceBase } : {}),
          ...(guidedCtx.patternSwatch ? { patternSwatchBytes: guidedCtx.patternSwatch.bytes } : {}),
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
        ...(input.colorSlug !== undefined ? { colorSlug: input.colorSlug } : {}),
        ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
        colorHex: input.colorHex,
        ...(input.textilePattern !== undefined ? { textilePattern: input.textilePattern } : {}),
        ...(input.patternSubtype !== undefined ? { patternSubtype: input.patternSubtype } : {}),
        ...(input.contrastSpec !== undefined ? { contrastSpec: input.contrastSpec } : {}),
      });

      const guidedPlacement: PrintPlacement = input.view.toLowerCase() === 'back' ? 'back' : 'default';
      const guidedVisualCalibration = toVisualCalibrationDto(input.visualCalibration);
      const guidedPrintGuides =
        guidedCtx.referencePhotos.length > 0 && artwork && artworkBinary
          ? await maybeAppendSyntheticGuide(deps, {
              existingGuides: guidedCtx.printGuides,
              referencePhotos: guidedCtx.referencePhotos,
              category: input.category,
              placement: guidedPlacement,
              visualCalibration: guidedVisualCalibration,
              widthInches: input.widthInches ?? guidedCtx.widthInches,
              heightInches: input.heightInches ?? guidedCtx.heightInches,
            })
          : [...guidedCtx.printGuides];

      const rendered =
        guidedCtx.referencePhotos.length > 0 && artwork && artworkBinary
          ? await deps.aiGenerator.generateGuidedMockup({
              category: input.category,
              view: input.view,
              placement: guidedPlacement,
              artworkBytes: artworkBinary.body,
              artworkMimeType: artwork.mimeType,
              referencePhotos: guidedCtx.referencePhotos,
              printGuides: guidedPrintGuides,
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
              ...(input.colorSlug !== undefined ? { colorSlug: input.colorSlug } : {}),
              ...(input.textilePattern !== undefined
                ? { textilePattern: input.textilePattern }
                : {}),
              ...(input.patternSubtype !== undefined
                ? { patternSubtype: input.patternSubtype }
                : {}),
              ...(input.contrastSpec !== undefined ? { contrastSpec: input.contrastSpec } : {}),
              patternSwatch: guidedCtx.patternSwatch,
              skipRecolor: guidedCtx.skipRecolor,
              resolutionMode: guidedCtx.resolutionMode,
              ...(input.specProvenance !== undefined
                ? { specProvenance: input.specProvenance }
                : {}),
              ...(guidedVisualCalibration !== undefined
                ? { visualCalibration: guidedVisualCalibration }
                : {}),
              scenePreset: input.scenePreset,
            })
          : await deps.aiGenerator.generateLifestyleScene({
              category: input.category,
              colorHex: input.colorHex,
              ...(input.colorName !== undefined ? { colorName: input.colorName } : {}),
              ...(input.colorSlug !== undefined ? { colorSlug: input.colorSlug } : {}),
              ...(input.textilePattern !== undefined
                ? { textilePattern: input.textilePattern }
                : {}),
              ...(input.patternSubtype !== undefined
                ? { patternSubtype: input.patternSubtype }
                : {}),
              ...(input.contrastSpec !== undefined ? { contrastSpec: input.contrastSpec } : {}),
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

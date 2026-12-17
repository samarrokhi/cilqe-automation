import {
  DomainError,
  err,
  normalizeColorSlug,
  ok,
  validatePrintZoneVisualCalibration,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  GenerateGuidedMockupPreviewRequest,
  GenerateGuidedMockupPreviewResponseDto,
  PrintSpecDocumentDto,
  ProductReferencePhotoDto,
} from '@cilqe/generated-types';
import type { ProviderMode } from '@cilqe/observability';
import { resolveGuidedReferencePhotos } from '../../domain/entities/product-reference-photo.js';
import type {
  AiMockupGeneratorPort,
  GuidedPatternSwatchInput,
  GuidedPrintGuideInput,
  GuidedReferenceImageInput,
} from '../../domain/ports/ai-mockup-generator.port.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';
import type { SyntheticGuideRendererPort } from '../../domain/ports/synthetic-guide-renderer.port.js';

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

export class GenerateGuidedMockupPreviewUseCase {
  public constructor(
    private readonly artworkRepository: ArtworkPackageRepository,
    private readonly referencePhotoRepository: ProductReferencePhotoRepository,
    private readonly printSpecRepository: PrintSpecDocumentRepository,
    private readonly objectStorage: ObjectStoragePort,
    private readonly aiGenerator: AiMockupGeneratorPort,
    private readonly providerMode: ProviderMode,
    private readonly syntheticGuideRenderer?: SyntheticGuideRendererPort,
  ) {}

  public async execute(
    req: GenerateGuidedMockupPreviewRequest,
  ): Promise<Result<GenerateGuidedMockupPreviewResponseDto>> {
    if (req.visualCalibration) {
      const calValidation = validatePrintZoneVisualCalibration(req.visualCalibration);
      if (!calValidation.ok) {
        return err(new DomainError(calValidation.code, calValidation.message));
      }
    }
    const artwork = await this.artworkRepository.findById(req.artworkPackageId);
    if (!artwork) {
      return err(
        new DomainError(
          'ARTWORK_PACKAGE_NOT_FOUND',
          `ArtworkPackage ${req.artworkPackageId} was not found.`,
        ),
      );
    }
    const artworkObj = await this.objectStorage.getObject(artwork.storageKey);
    if (!artworkObj) {
      return err(
        new DomainError(
          'ARTWORK_PACKAGE_NOT_FOUND',
          `ArtworkPackage ${artwork.id} bytes were not found in storage.`,
        ),
      );
    }

    const uniquePhotoIds = [...new Set(req.referencePhotoIds.map((id) => id.trim()).filter(Boolean))];
    const candidatePhotosById = new Map<string, ProductReferencePhotoDto>();
    for (const photoId of uniquePhotoIds) {
      const photo = await this.referencePhotoRepository.findById(photoId);
      if (photo) {
        candidatePhotosById.set(photo.id, photo);
      }
    }

    const targetColorSlug = normalizeColorSlug(req.colorName, req.colorSlug);
    if (targetColorSlug && candidatePhotosById.size > 0) {
      const familyKeys = new Set(
        [...candidatePhotosById.values()].map((p) => p.blankFamilyKey).filter(Boolean),
      );
      for (const familyKey of familyKeys) {
        const familyColorPhotos = await this.referencePhotoRepository.list({
          blankFamilyKey: familyKey,
          colorSlug: targetColorSlug,
        });
        for (const p of familyColorPhotos) {
          if (!candidatePhotosById.has(p.id)) {
            candidatePhotosById.set(p.id, p);
          }
        }
      }
    }

    if (candidatePhotosById.size === 0) {
      return err(
        new DomainError(
          'REFERENCE_PHOTO_NOT_FOUND',
          'No uploaded product reference photos could be resolved for this preview.',
        ),
      );
    }

    const resolvedRefs = resolveGuidedReferencePhotos({
      photos: [...candidatePhotosById.values()],
      view: req.view,
      ...(targetColorSlug !== undefined ? { colorSlug: targetColorSlug } : {}),
      ...(req.colorHex !== undefined ? { colorHex: req.colorHex } : {}),
      ...(req.colorName !== undefined ? { colorName: req.colorName } : {}),
      ...(req.textilePattern !== undefined ? { textilePattern: req.textilePattern } : {}),
      ...(req.patternSubtype !== undefined ? { patternSubtype: req.patternSubtype } : {}),
      ...(req.contrastSpec !== undefined ? { contrastSpec: req.contrastSpec } : {}),
    });

    const loadedPhotos: GuidedReferenceImageInput[] = [];
    for (const photo of resolvedRefs.basePhotos) {
      const obj = await this.objectStorage.getObject(photo.storageKey);
      if (!obj) continue;
      loadedPhotos.push({
        bytes: obj.body,
        mimeType: photo.mimeType,
        view: photo.view,
        label: photo.label,
        notes: photo.notes ?? null,
      });
    }

    if (loadedPhotos.length === 0) {
      return err(
        new DomainError(
          'REFERENCE_PHOTO_NOT_FOUND',
          'No uploaded product reference photos could be resolved for this preview.',
        ),
      );
    }

    let patternSwatch: GuidedPatternSwatchInput | null = null;
    if (resolvedRefs.swatchPhoto) {
      const swatchObj = await this.objectStorage.getObject(resolvedRefs.swatchPhoto.storageKey);
      if (swatchObj) {
        patternSwatch = {
          bytes: swatchObj.body,
          mimeType: resolvedRefs.swatchPhoto.mimeType,
          label: resolvedRefs.swatchPhoto.label,
        };
      }
    }

    const uniqueGuideIds = [...new Set((req.printSpecIds ?? []).map((id) => id.trim()).filter(Boolean))];
    const loadedGuides: GuidedPrintGuideInput[] = [];
    let inferredWidthIn: number | undefined;
    let inferredHeightIn: number | undefined;

    for (const specId of uniqueGuideIds) {
      const record = await this.printSpecRepository.findRecordById(specId);
      if (!record) continue;
      const sourceObj = await this.objectStorage.getObject(record.sourceStorageKey);
      const previewObj = await this.objectStorage.getObject(record.dto.previewStorageKey);
      const bytes = sourceObj?.body ?? previewObj?.body;
      if (!bytes) continue;

      if (inferredWidthIn === undefined && record.dto.detectedAreas.length > 0) {
        const matchedArea =
          record.dto.detectedAreas.find((a) => a.placement === req.placement) ??
          record.dto.detectedAreas[0]!;
        inferredWidthIn = matchedArea.widthInches;
        inferredHeightIn = matchedArea.heightInches;
      }

      loadedGuides.push({
        bytes,
        mimeType: sourceObj ? record.dto.sourceMimeType : 'image/png',
        ...(previewObj ? { previewPngBytes: previewObj.body } : {}),
        filename: record.dto.sourceFilename,
        summary: summarizePrintSpec(record.dto),
      });
    }

    const widthInches = req.widthInches ?? inferredWidthIn;
    const heightInches = req.heightInches ?? inferredHeightIn;

    let usedSyntheticGuide = false;
    if (loadedGuides.length === 0 && req.visualCalibration && this.syntheticGuideRenderer) {
      let targetPhotoBytes: Uint8Array | undefined;
      const targetRefId = req.visualCalibration.referencePhotoId.trim();
      const targetPhotoDto =
        candidatePhotosById.get(targetRefId) ??
        (await this.referencePhotoRepository.findById(targetRefId));
      if (targetPhotoDto) {
        const obj = await this.objectStorage.getObject(targetPhotoDto.storageKey);
        if (obj) {
          targetPhotoBytes = obj.body;
        }
      }
      if (!targetPhotoBytes) {
        targetPhotoBytes = loadedPhotos[0]?.bytes;
      }

      if (targetPhotoBytes) {
        const synthetic = await this.syntheticGuideRenderer.renderSyntheticGuide({
          referencePhotoBytes: targetPhotoBytes,
          category: req.category,
          placement: req.placement,
          visualCalibration: req.visualCalibration,
          ...(widthInches !== undefined ? { widthInches } : {}),
          ...(heightInches !== undefined ? { heightInches } : {}),
        });
        loadedGuides.push({
          bytes: synthetic.pngBytes,
          mimeType: 'image/png',
          previewPngBytes: synthetic.pngBytes,
          filename: 'synthetic-visual-guide.png',
          summary: synthetic.summary,
          isSynthetic: true,
        });
        usedSyntheticGuide = true;
      }
    }

    try {
      const rendered = await this.aiGenerator.generateGuidedMockup({
        category: req.category,
        view: req.view,
        placement: req.placement,
        artworkBytes: artworkObj.body,
        artworkMimeType: artwork.mimeType,
        referencePhotos: loadedPhotos,
        printGuides: loadedGuides,
        ...(widthInches !== undefined ? { widthInches } : {}),
        ...(heightInches !== undefined ? { heightInches } : {}),
        ...(req.placementNotes !== undefined ? { placementNotes: req.placementNotes } : {}),
        ...(req.colorHex !== undefined ? { colorHex: req.colorHex } : {}),
        ...(req.colorName !== undefined ? { colorName: req.colorName } : {}),
        ...(targetColorSlug !== undefined ? { colorSlug: targetColorSlug } : {}),
        ...(req.textilePattern !== undefined ? { textilePattern: req.textilePattern } : {}),
        ...(req.patternSubtype !== undefined ? { patternSubtype: req.patternSubtype } : {}),
        ...(req.contrastSpec !== undefined ? { contrastSpec: req.contrastSpec } : {}),
        patternSwatch,
        skipRecolor: resolvedRefs.skipRecolor,
        resolutionMode: resolvedRefs.mode,
        ...(req.outputQuality !== undefined ? { outputQuality: req.outputQuality } : {}),
        ...(req.scenePreset !== undefined ? { scenePreset: req.scenePreset } : {}),
        ...(req.customPrompt !== undefined ? { customPrompt: req.customPrompt } : {}),
        ...(req.specProvenance !== undefined ? { specProvenance: req.specProvenance } : {}),
        ...(req.visualCalibration !== undefined
          ? { visualCalibration: req.visualCalibration }
          : {}),
      });

      return ok({
        previewBase64: Buffer.from(rendered.bytes).toString('base64'),
        mimeType: 'image/webp',
        widthPx: rendered.widthPx,
        heightPx: rendered.heightPx,
        view: req.view,
        placement: req.placement,
        referencePhotoCount: loadedPhotos.length,
        printGuideCount: loadedGuides.length,
        engine: this.providerMode === 'mock' ? 'GEMINI_MOCK' : 'GEMINI_MULTIMODAL',
        notes: req.placementNotes ?? null,
        usedSyntheticGuide,
      });
    } catch (cause) {
      return err(
        new DomainError(
          'GUIDED_MOCKUP_FAILED',
          cause instanceof Error ? cause.message : 'Guided mockup generation failed.',
        ),
      );
    }
  }
}

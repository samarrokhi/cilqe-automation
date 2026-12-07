import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  GenerateGuidedMockupPreviewRequest,
  GenerateGuidedMockupPreviewResponseDto,
  PrintSpecDocumentDto,
} from '@cilqe/generated-types';
import type { ProviderMode } from '@cilqe/observability';
import type {
  AiMockupGeneratorPort,
  GuidedPrintGuideInput,
  GuidedReferenceImageInput,
} from '../../domain/ports/ai-mockup-generator.port.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { PrintSpecDocumentRepository } from '../../domain/ports/print-spec-document.repository.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';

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
  ) {}

  public async execute(
    req: GenerateGuidedMockupPreviewRequest,
  ): Promise<Result<GenerateGuidedMockupPreviewResponseDto>> {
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
    const loadedPhotos: GuidedReferenceImageInput[] = [];
    for (const photoId of uniquePhotoIds) {
      const photo = await this.referencePhotoRepository.findById(photoId);
      if (!photo) continue;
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

    const targetView = req.view.trim().toLowerCase();
    loadedPhotos.sort((a, b) => {
      const aMatch = a.view.toLowerCase() === targetView ? 0 : 1;
      const bMatch = b.view.toLowerCase() === targetView ? 0 : 1;
      return aMatch - bMatch;
    });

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
        ...(req.textilePattern !== undefined ? { textilePattern: req.textilePattern } : {}),
        ...(req.scenePreset !== undefined ? { scenePreset: req.scenePreset } : {}),
        ...(req.customPrompt !== undefined ? { customPrompt: req.customPrompt } : {}),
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

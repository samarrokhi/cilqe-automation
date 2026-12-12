import {
  DomainError,
  computeCanonicalSha256,
  err,
  normalizeColorSlug,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  ProductReferencePhotoDto,
  SynthesizePatternedBlankRequest,
  SynthesizePatternedBlankResponseDto,
} from '@cilqe/generated-types';
import type { ProviderMode } from '@cilqe/observability';
import { normalizeReferencePhotoView } from '../../domain/entities/product-reference-photo.js';
import type {
  AiMockupGeneratorPort,
  GuidedPatternSwatchInput,
} from '../../domain/ports/ai-mockup-generator.port.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';

export interface SynthesizePatternedBlankInput {
  readonly request: SynthesizePatternedBlankRequest;
  readonly idempotencyKey?: string;
  readonly createdBy: string;
}

export class SynthesizePatternedBlankUseCase {
  public constructor(
    private readonly referencePhotoRepository: ProductReferencePhotoRepository,
    private readonly objectStorage: ObjectStoragePort,
    private readonly aiGenerator: AiMockupGeneratorPort,
    private readonly providerMode: ProviderMode,
  ) {}

  public async execute(
    input: SynthesizePatternedBlankInput,
  ): Promise<Result<SynthesizePatternedBlankResponseDto>> {
    const req = input.request;
    const engine = this.providerMode === 'mock' ? 'GEMINI_MOCK' : 'GEMINI_MULTIMODAL';

    const basePhoto = await this.referencePhotoRepository.findById(req.baseReferencePhotoId);
    if (!basePhoto) {
      return err(
        new DomainError(
          'REFERENCE_PHOTO_NOT_FOUND',
          `Base ProductReferencePhoto ${req.baseReferencePhotoId} was not found.`,
        ),
      );
    }
    const baseObj = await this.objectStorage.getObject(basePhoto.storageKey);
    if (!baseObj) {
      return err(
        new DomainError(
          'REFERENCE_PHOTO_NOT_FOUND',
          `Base ProductReferencePhoto bytes ${basePhoto.storageKey} were not found in storage.`,
        ),
      );
    }

    let swatchPhoto: ProductReferencePhotoDto | null = null;
    let swatchInput: GuidedPatternSwatchInput | null = null;
    if (req.swatchReferencePhotoId) {
      swatchPhoto = await this.referencePhotoRepository.findById(req.swatchReferencePhotoId);
      if (!swatchPhoto) {
        return err(
          new DomainError(
            'REFERENCE_PHOTO_NOT_FOUND',
            `Swatch ProductReferencePhoto ${req.swatchReferencePhotoId} was not found.`,
          ),
        );
      }
      const swatchObj = await this.objectStorage.getObject(swatchPhoto.storageKey);
      if (!swatchObj) {
        return err(
          new DomainError(
            'REFERENCE_PHOTO_NOT_FOUND',
            `Swatch ProductReferencePhoto bytes ${swatchPhoto.storageKey} were not found in storage.`,
          ),
        );
      }
      swatchInput = {
        bytes: swatchObj.body,
        mimeType: swatchPhoto.mimeType,
        label: swatchPhoto.label,
      };
    }

    const colorSlug = normalizeColorSlug(req.colorName, req.colorSlug);
    if (!colorSlug) {
      return err(new DomainError('COLOR_SLUG_REQUIRED', 'colorSlug is required.'));
    }

    const view = normalizeReferencePhotoView(req.view);
    const requestHash = computeCanonicalSha256({
      blankFamilyKey: req.blankFamilyKey.trim(),
      category: req.category,
      view,
      baseContentHash: basePhoto.contentHash,
      swatchContentHash: swatchPhoto?.contentHash ?? null,
      colorSlug,
      colorName: req.colorName.trim(),
      colorHex: req.colorHex ?? null,
      textilePattern: req.textilePattern,
      patternSubtype: req.patternSubtype ?? null,
      contrastSpec: req.contrastSpec ?? null,
      outputQuality: req.outputQuality ?? 'STANDARD_2K',
      customPrompt: req.customPrompt?.trim() ?? null,
    });

    const idempotencyKey = input.idempotencyKey?.trim() || null;
    if (idempotencyKey) {
      const existing = await this.referencePhotoRepository.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return err(
            new DomainError(
              'IDEMPOTENCY_KEY_CONFLICT',
              'Idempotency-Key was already used with a different blank synthesis payload.',
            ),
          );
        }
        return ok({
          photo: existing.dto,
          engine,
          replayed: true,
        });
      }
    }

    let rendered;
    try {
      rendered = await this.aiGenerator.synthesizePatternedBlank({
        category: req.category,
        view,
        basePhoto: {
          bytes: baseObj.body,
          mimeType: basePhoto.mimeType,
          view: basePhoto.view,
          label: basePhoto.label,
          notes: basePhoto.notes ?? null,
        },
        patternSwatch: swatchInput,
        colorSlug,
        colorName: req.colorName.trim(),
        ...(req.colorHex !== undefined ? { colorHex: req.colorHex } : {}),
        textilePattern: req.textilePattern,
        ...(req.patternSubtype !== undefined ? { patternSubtype: req.patternSubtype } : {}),
        ...(req.contrastSpec !== undefined ? { contrastSpec: req.contrastSpec } : {}),
        ...(req.outputQuality !== undefined ? { outputQuality: req.outputQuality } : {}),
        ...(req.customPrompt !== undefined ? { customPrompt: req.customPrompt } : {}),
      });
    } catch (cause) {
      return err(
        new DomainError(
          'BLANK_SYNTHESIS_FAILED',
          cause instanceof Error ? cause.message : 'Patterned blank synthesis failed.',
        ),
      );
    }

    const id = globalThis.crypto.randomUUID();
    const storageKey = `reference-photos/${rendered.contentHash}.webp`;

    await this.objectStorage.putObjectIfAbsent({
      key: storageKey,
      body: rendered.bytes,
      contentType: rendered.mimeType,
    });

    const dto: ProductReferencePhotoDto = {
      id,
      blankFamilyKey: req.blankFamilyKey.trim(),
      category: req.category,
      view,
      label: `${basePhoto.label} — ${req.colorName.trim()}`.slice(0, 200),
      notes: swatchPhoto
        ? `Synthesized from ${basePhoto.id} + swatch ${swatchPhoto.id}`
        : `Synthesized from ${basePhoto.id}`,
      colorSlug,
      textilePattern: req.textilePattern,
      patternSubtype: req.patternSubtype ?? null,
      photoRole: 'COLORWAY_EXACT',
      contentHash: rendered.contentHash,
      storageKey,
      mimeType: rendered.mimeType,
      widthPx: rendered.widthPx,
      heightPx: rendered.heightPx,
      imageUrl: `/v1/reference-photos/${id}/image`,
      createdBy: input.createdBy.trim() || 'unknown',
      createdAt: new Date().toISOString(),
    };

    await this.referencePhotoRepository.save(dto, {
      idempotencyKey,
      requestHash,
    });

    return ok({
      photo: dto,
      engine,
      replayed: false,
    });
  }
}

import {
  DomainError,
  computeCanonicalSha256,
  err,
  normalizeColorSlug,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  PatternSubtype,
  ProductReferencePhotoDto,
  ReferencePhotoRole,
  TextilePattern,
} from '@cilqe/generated-types';
import {
  MAX_REFERENCE_PHOTO_BYTES,
  normalizeReferencePhotoRole,
  normalizeReferencePhotoView,
} from '../../domain/entities/product-reference-photo.js';
import type { ImageProcessorPort } from '../../domain/ports/image-processor.port.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';

export interface UploadProductReferencePhotoInput {
  readonly fileBytes: Uint8Array;
  readonly declaredMimeType?: string;
  readonly blankFamilyKey: string;
  readonly category: BlankCategory;
  readonly view: string;
  readonly label?: string;
  readonly notes?: string | null;
  readonly colorSlug?: string | null;
  readonly textilePattern?: TextilePattern | null;
  readonly patternSubtype?: PatternSubtype | null;
  readonly photoRole?: ReferencePhotoRole | string | null;
  readonly idempotencyKey?: string;
  readonly createdBy: string;
}

export interface UploadProductReferencePhotoOutput {
  readonly photo: ProductReferencePhotoDto;
  readonly replayed: boolean;
}

function extensionForMime(mime: 'image/png' | 'image/jpeg' | 'image/webp'): string {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/webp') return 'webp';
  return 'png';
}

export class UploadProductReferencePhotoUseCase {
  public constructor(
    private readonly repository: ProductReferencePhotoRepository,
    private readonly imageProcessor: ImageProcessorPort,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(
    input: UploadProductReferencePhotoInput,
  ): Promise<Result<UploadProductReferencePhotoOutput>> {
    if (input.fileBytes.byteLength === 0) {
      return err(new DomainError('INVALID_IMAGE_FILE', 'Uploaded reference photo is empty.'));
    }
    if (input.fileBytes.byteLength > MAX_REFERENCE_PHOTO_BYTES) {
      return err(
        new DomainError(
          'IMAGE_TOO_LARGE',
          `Reference photo exceeds ${MAX_REFERENCE_PHOTO_BYTES / (1024 * 1024)} MB limit.`,
        ),
      );
    }

    const blankFamilyKey = input.blankFamilyKey.trim();
    if (!blankFamilyKey) {
      return err(new DomainError('INVALID_BLANK_FAMILY', 'blankFamilyKey is required.'));
    }

    const view = normalizeReferencePhotoView(input.view);
    const photoRole = normalizeReferencePhotoRole(input.photoRole);
    const colorSlug = normalizeColorSlug(undefined, input.colorSlug) ?? null;

    if ((photoRole === 'COLORWAY_EXACT' || photoRole === 'PATTERN_SWATCH') && !colorSlug) {
      return err(
        new DomainError(
          'COLOR_SLUG_REQUIRED',
          `colorSlug is required when photoRole is ${photoRole}.`,
        ),
      );
    }

    const textilePattern = input.textilePattern ?? null;
    const patternSubtype = input.patternSubtype ?? null;
    const label = (input.label ?? '').trim().slice(0, 200) || `Reference photo (${view})`;
    const notes = input.notes?.trim() ? input.notes.trim().slice(0, 500) : null;

    let inspected;
    try {
      inspected = await this.imageProcessor.inspectReferencePhoto(
        input.fileBytes,
        input.declaredMimeType,
      );
    } catch (cause) {
      if (cause instanceof DomainError) {
        return err(cause);
      }
      return err(
        new DomainError(
          'INVALID_IMAGE_FILE',
          cause instanceof Error ? cause.message : 'Unable to decode product reference photo.',
        ),
      );
    }

    const requestHash = computeCanonicalSha256({
      contentHash: inspected.contentHash,
      blankFamilyKey,
      category: input.category,
      view,
      label,
      notes,
      colorSlug,
      textilePattern,
      patternSubtype,
      photoRole,
    });

    const idempotencyKey = input.idempotencyKey?.trim() || null;
    if (idempotencyKey) {
      const existing = await this.repository.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return err(
            new DomainError(
              'IDEMPOTENCY_KEY_CONFLICT',
              'Idempotency-Key was already used with a different reference photo payload.',
            ),
          );
        }
        return ok({ photo: existing.dto, replayed: true });
      }
    }

    const id = globalThis.crypto.randomUUID();
    const ext = extensionForMime(inspected.mimeType);
    const storageKey = `reference-photos/${inspected.contentHash}.${ext}`;

    await this.objectStorage.putObjectIfAbsent({
      key: storageKey,
      body: inspected.normalizedBytes,
      contentType: inspected.mimeType,
    });

    const dto: ProductReferencePhotoDto = {
      id,
      blankFamilyKey,
      category: input.category,
      view,
      label,
      notes,
      colorSlug,
      textilePattern,
      patternSubtype,
      photoRole,
      contentHash: inspected.contentHash,
      storageKey,
      mimeType: inspected.mimeType,
      widthPx: inspected.widthPx,
      heightPx: inspected.heightPx,
      imageUrl: `/v1/reference-photos/${id}/image`,
      createdBy: input.createdBy.trim() || 'unknown',
      createdAt: new Date().toISOString(),
    };

    await this.repository.save(dto, {
      idempotencyKey,
      requestHash,
    });

    return ok({ photo: dto, replayed: false });
  }
}

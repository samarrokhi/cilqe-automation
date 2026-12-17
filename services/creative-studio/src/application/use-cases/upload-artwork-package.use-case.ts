import {
  DomainError,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type { ArtworkPackageDto } from '@cilqe/generated-types';
import {
  ALLOWED_ARTWORK_MIME_TYPES,
  ArtworkPackage,
  MAX_ARTWORK_BYTES,
} from '../../domain/entities/artwork-package.js';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { ImageProcessorPort } from '../../domain/ports/image-processor.port.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';

export interface UploadArtworkPackageInput {
  readonly title: string;
  readonly targetProfileId?: string;
  readonly declaredMimeType?: string;
  readonly fileBytes: Uint8Array;
  readonly idempotencyKey?: string;
  readonly uploadedBy: string;
}

export interface UploadArtworkPackageOutput {
  readonly artwork: ArtworkPackageDto;
  readonly replayed: boolean;
}

function extForMime(mime: 'image/png' | 'image/jpeg' | 'image/webp'): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg') return 'jpg';
  return 'webp';
}

export class UploadArtworkPackageUseCase {
  public constructor(
    private readonly repository: ArtworkPackageRepository,
    private readonly imageProcessor: ImageProcessorPort,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(
    input: UploadArtworkPackageInput,
  ): Promise<Result<UploadArtworkPackageOutput>> {
    if (input.fileBytes.byteLength === 0) {
      return err(new DomainError('INVALID_FILE_SIZE', 'Artwork file cannot be empty.'));
    }
    if (input.fileBytes.byteLength > MAX_ARTWORK_BYTES) {
      return err(
        new DomainError(
          'ARTWORK_TOO_LARGE',
          `Artwork file exceeds maximum allowed size of ${MAX_ARTWORK_BYTES} bytes.`,
        ),
      );
    }

    let inspected;
    try {
      inspected = await this.imageProcessor.inspectAndNormalize(
        input.fileBytes,
        input.declaredMimeType,
      );
    } catch (cause) {
      return err(
        new DomainError(
          'INVALID_IMAGE_FILE',
          cause instanceof Error ? cause.message : 'Unable to decode uploaded image.',
        ),
      );
    }

    if (!ALLOWED_ARTWORK_MIME_TYPES.has(inspected.mimeType)) {
      return err(
        new DomainError(
          'UNSUPPORTED_ARTWORK_MIME',
          `Unsupported artwork MIME type: ${inspected.mimeType}.`,
        ),
      );
    }

    const requestHash = computeCanonicalSha256({
      title: input.title.trim(),
      targetProfileId: input.targetProfileId ?? null,
      contentHash: inspected.contentHash,
    });

    const idempotencyKey = input.idempotencyKey?.trim() || null;
    if (idempotencyKey) {
      const existing = await this.repository.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return err(
            new DomainError(
              'IDEMPOTENCY_KEY_CONFLICT',
              'Idempotency-Key was already used with a different artwork payload.',
            ),
          );
        }
        return ok({ artwork: existing.dto, replayed: true });
      }
    }

    const ext = extForMime(inspected.mimeType);
    const storageKey = `artwork/${inspected.contentHash}.${ext}`;
    const thumbnailKey = `artwork/${inspected.contentHash}.thumb.webp`;

    const created = ArtworkPackage.create({
      id: globalThis.crypto.randomUUID(),
      title: input.title,
      contentHash: inspected.contentHash,
      storageKey,
      thumbnailKey,
      mimeType: inspected.mimeType,
      widthPx: inspected.widthPx,
      heightPx: inspected.heightPx,
      hasAlpha: inspected.hasAlpha,
      ...(inspected.opaqueBackgroundWarning !== undefined
        ? { opaqueBackgroundWarning: inspected.opaqueBackgroundWarning }
        : {}),
      ...(inspected.hardBorderNearEdgeWarning !== undefined
        ? { hardBorderNearEdgeWarning: inspected.hardBorderNearEdgeWarning }
        : {}),
      colorSpace: inspected.colorSpace,
      fileSizeBytes: inspected.normalizedBytes.byteLength,
      ...(input.targetProfileId !== undefined
        ? { targetProfileId: input.targetProfileId }
        : {}),
      uploadedBy: input.uploadedBy,
    });
    if (!created.ok) return created;

    await this.objectStorage.putObjectIfAbsent({
      key: storageKey,
      body: inspected.normalizedBytes,
      contentType: inspected.mimeType,
    });
    await this.objectStorage.putObjectIfAbsent({
      key: thumbnailKey,
      body: inspected.thumbnailWebpBytes,
      contentType: 'image/webp',
    });

    const dto = created.value.toDto();
    await this.repository.save(dto, { idempotencyKey, requestHash });

    return ok({ artwork: dto, replayed: false });
  }
}

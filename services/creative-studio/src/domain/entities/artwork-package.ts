import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { ArtworkPackageDto, ArtworkPreflightCheckDto } from '@cilqe/generated-types';
import { evaluateArtworkPreflight } from './print-profile.js';

export const MAX_ARTWORK_BYTES = 25 * 1024 * 1024;
export const ALLOWED_ARTWORK_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export interface CreateArtworkPackageInput {
  readonly id: string;
  readonly title: string;
  readonly contentHash: string;
  readonly storageKey: string;
  readonly thumbnailKey: string;
  readonly mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly widthPx: number;
  readonly heightPx: number;
  readonly hasAlpha: boolean;
  readonly opaqueBackgroundWarning?: boolean;
  readonly hardBorderNearEdgeWarning?: boolean;
  readonly colorSpace: string;
  readonly fileSizeBytes: number;
  readonly targetProfileId?: string;
  readonly uploadedBy: string;
  readonly createdAt?: string;
}

export class ArtworkPackage {
  private constructor(private readonly props: ArtworkPackageDto) {}

  public get id(): string {
    return this.props.id;
  }

  public get contentHash(): string {
    return this.props.contentHash;
  }

  public get compatibleProfileIds(): readonly string[] {
    return this.props.compatibleProfileIds;
  }

  public static create(input: CreateArtworkPackageInput): Result<ArtworkPackage> {
    const title = input.title.trim();
    if (!title || title.length > 200) {
      return err(
        new DomainError('INVALID_TITLE', 'Artwork title must be between 1 and 200 characters.'),
      );
    }

    if (!ALLOWED_ARTWORK_MIME_TYPES.has(input.mimeType)) {
      return err(
        new DomainError(
          'UNSUPPORTED_ARTWORK_MIME',
          `Unsupported artwork MIME type: ${input.mimeType}. Expected PNG, JPEG, or WebP.`,
        ),
      );
    }

    if (!Number.isInteger(input.fileSizeBytes) || input.fileSizeBytes <= 0) {
      return err(new DomainError('INVALID_FILE_SIZE', 'Artwork file cannot be empty.'));
    }

    if (input.fileSizeBytes > MAX_ARTWORK_BYTES) {
      return err(
        new DomainError(
          'ARTWORK_TOO_LARGE',
          `Artwork file exceeds maximum allowed size of ${MAX_ARTWORK_BYTES} bytes.`,
        ),
      );
    }

    const preflight = evaluateArtworkPreflight(
      {
        widthPx: input.widthPx,
        heightPx: input.heightPx,
        hasAlpha: input.hasAlpha,
        ...(input.hardBorderNearEdgeWarning !== undefined
          ? { hardBorderNearEdgeWarning: input.hardBorderNearEdgeWarning }
          : {}),
      },
      input.targetProfileId,
    );
    if (!preflight.ok) return preflight;

    if (preflight.value.compatibleProfileIds.length === 0) {
      return err(
        new DomainError(
          'ARTWORK_PREFLIGHT_FAILED',
          'Artwork failed 300 DPI / transparency pre-flight checks for all target print profiles.',
          { preflightChecks: preflight.value.preflightChecks },
        ),
      );
    }

    return ok(
      new ArtworkPackage({
        id: input.id,
        title,
        contentHash: input.contentHash,
        storageKey: input.storageKey,
        thumbnailKey: input.thumbnailKey,
        mimeType: input.mimeType,
        widthPx: input.widthPx,
        heightPx: input.heightPx,
        hasAlpha: input.hasAlpha,
        ...(input.opaqueBackgroundWarning !== undefined
          ? { opaqueBackgroundWarning: input.opaqueBackgroundWarning }
          : {}),
        ...(input.hardBorderNearEdgeWarning !== undefined
          ? { hardBorderNearEdgeWarning: input.hardBorderNearEdgeWarning }
          : {}),
        colorSpace: input.colorSpace || 'srgb',
        fileSizeBytes: input.fileSizeBytes,
        compatibleProfileIds: preflight.value.compatibleProfileIds,
        preflightChecks: preflight.value.preflightChecks,
        uploadedBy: input.uploadedBy.trim() || 'unknown',
        createdAt: input.createdAt ?? new Date().toISOString(),
      }),
    );
  }

  public static rehydrate(dto: ArtworkPackageDto): ArtworkPackage {
    return new ArtworkPackage({
      ...dto,
      compatibleProfileIds: [...dto.compatibleProfileIds],
      preflightChecks: dto.preflightChecks.map(
        (c): ArtworkPreflightCheckDto => ({ ...c, reasons: [...c.reasons] }),
      ),
    });
  }

  public isCompatibleWith(profileId: string): boolean {
    return this.props.compatibleProfileIds.includes(profileId);
  }

  public toDto(): ArtworkPackageDto {
    return structuredClone(this.props);
  }
}

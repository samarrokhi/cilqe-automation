import {
  DomainError,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  BlankCategory,
  BlankTintMode,
  StudioBlankBaseDto,
  StudioPrintZoneDto,
  TextilePattern,
} from '@cilqe/generated-types';
import { normalizeColorSlug } from '../../domain/entities/studio-blank-base.js';
import type { BlankCalibratorPort } from '../../domain/ports/blank-calibrator.port.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';

export interface UploadStudioBlankBaseInput {
  readonly fileBytes: Uint8Array;
  readonly declaredMimeType?: string;
  readonly category: BlankCategory;
  readonly view: string;
  readonly title: string;
  readonly blankFamilyKey: string;
  readonly textilePattern: TextilePattern;
  readonly tintMode: BlankTintMode;
  readonly colorSlug?: string;
  readonly printZone?: StudioPrintZoneDto;
  readonly idempotencyKey?: string;
  readonly createdBy: string;
}

export interface UploadStudioBlankBaseOutput {
  readonly blankBase: StudioBlankBaseDto;
  readonly replayed: boolean;
}

export class UploadStudioBlankBaseUseCase {
  public constructor(
    private readonly repository: StudioBlankBaseRepository,
    private readonly calibrator: BlankCalibratorPort,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(
    input: UploadStudioBlankBaseInput,
  ): Promise<Result<UploadStudioBlankBaseOutput>> {
    const title = input.title.trim();
    if (!title || title.length > 200) {
      return err(
        new DomainError('INVALID_TITLE', 'Blank base title must be between 1 and 200 characters.'),
      );
    }

    const blankFamilyKey = input.blankFamilyKey.trim();
    if (!blankFamilyKey) {
      return err(
        new DomainError('INVALID_BLANK_FAMILY', 'blankFamilyKey is required.'),
      );
    }

    const view = input.view.trim().toLowerCase() || 'front';
    const colorSlug = normalizeColorSlug(undefined, input.colorSlug) ?? null;

    if (input.tintMode === 'SVG') {
      return err(
        new DomainError(
          'INVALID_TINT_MODE',
          'Uploaded photo blank bases must use tintMode NONE or RECOLOR.',
        ),
      );
    }
    if (input.tintMode === 'NONE' && !colorSlug) {
      return err(
        new DomainError(
          'COLOR_SLUG_REQUIRED',
          'colorSlug is required when tintMode is NONE (exact colorway/pattern photo).',
        ),
      );
    }

    let calibrated;
    try {
      calibrated = await this.calibrator.calibrateBlankPhoto({
        bytes: input.fileBytes,
        category: input.category,
        view,
        ...(input.declaredMimeType !== undefined
          ? { declaredMimeType: input.declaredMimeType }
          : {}),
      });
    } catch (cause) {
      if (cause instanceof DomainError) {
        return err(cause);
      }
      return err(
        new DomainError(
          'INVALID_IMAGE_FILE',
          cause instanceof Error ? cause.message : 'Unable to calibrate studio blank photo.',
        ),
      );
    }

    const requestHash = computeCanonicalSha256({
      contentHash: calibrated.contentHash,
      category: input.category,
      view,
      title,
      blankFamilyKey,
      textilePattern: input.textilePattern,
      tintMode: input.tintMode,
      colorSlug,
      printZone: input.printZone ?? null,
    });

    const idempotencyKey = input.idempotencyKey?.trim() || null;
    if (idempotencyKey) {
      const existing = await this.repository.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return err(
            new DomainError(
              'IDEMPOTENCY_KEY_CONFLICT',
              'Idempotency-Key was already used with a different studio blank payload.',
            ),
          );
        }
        return ok({ blankBase: existing.dto, replayed: true });
      }
    }

    const prefix = `blanks/${calibrated.contentHash}`;
    const assetPackKeys = {
      baseImageKey: `${prefix}/base.png`,
      maskImageKey: `${prefix}/mask.png`,
      displacementMapKey: `${prefix}/displacement.png`,
      lightingMapKey: `${prefix}/lighting.png`,
    };

    await Promise.all([
      this.objectStorage.putObjectIfAbsent({
        key: assetPackKeys.baseImageKey,
        body: calibrated.basePngBytes,
        contentType: 'image/png',
      }),
      this.objectStorage.putObjectIfAbsent({
        key: assetPackKeys.maskImageKey,
        body: calibrated.maskPngBytes,
        contentType: 'image/png',
      }),
      this.objectStorage.putObjectIfAbsent({
        key: assetPackKeys.displacementMapKey,
        body: calibrated.displacementPngBytes,
        contentType: 'image/png',
      }),
      this.objectStorage.putObjectIfAbsent({
        key: assetPackKeys.lightingMapKey,
        body: calibrated.lightingPngBytes,
        contentType: 'image/png',
      }),
    ]);

    const now = new Date().toISOString();
    const dto: StudioBlankBaseDto = {
      id: globalThis.crypto.randomUUID(),
      blankFamilyKey,
      category: input.category,
      view,
      title,
      textilePattern: input.textilePattern,
      colorSlug,
      tintMode: input.tintMode,
      assetPackKeys,
      geometryCalibration: calibrated.geometryCalibration,
      printZone: input.printZone ?? calibrated.defaultPrintZone,
      outputSizePx: calibrated.outputSizePx,
      calibrationVersion: 2,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    await this.repository.save(dto, {
      contentHash: calibrated.contentHash,
      idempotencyKey,
      requestHash,
      createdBy: input.createdBy.trim() || 'unknown',
    });

    return ok({ blankBase: dto, replayed: false });
  }
}

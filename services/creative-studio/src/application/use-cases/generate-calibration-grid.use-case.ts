import {
  DomainError,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  CalibrationGridResponseDto,
  GenerateCalibrationGridRequest,
} from '@cilqe/generated-types';
import { computeCalibrationGridDimensions } from '../../domain/entities/print-spec-document.js';
import type { CalibrationGridRendererPort } from '../../domain/ports/calibration-grid-renderer.port.js';
import type { ObjectStoragePort } from '../../domain/ports/object-storage.port.js';

const CONTENT_HASH_RE = /^[a-f0-9]{64}$/i;

export class GenerateCalibrationGridUseCase {
  public constructor(
    private readonly renderer: CalibrationGridRendererPort,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(
    input: GenerateCalibrationGridRequest,
  ): Promise<Result<CalibrationGridResponseDto>> {
    const minDpi = input.minDpi ?? 300;
    const bleedMarginPx = input.bleedMarginPx ?? 0;
    const safeMarginPx = input.safeMarginPx ?? 150;
    const requireAlpha = input.requireAlpha ?? true;
    const label = input.label?.trim() || null;

    const dims = computeCalibrationGridDimensions(input.widthInches, input.heightInches, minDpi);
    if (!dims.withinLimits) {
      return err(
        new DomainError(
          'CALIBRATION_GRID_TOO_LARGE',
          `Calibration grid ${dims.widthPx}x${dims.heightPx} exceeds 10000px per axis or 64 MP memory guardrail.`,
        ),
      );
    }

    const contentHash = computeCanonicalSha256({
      widthInches: input.widthInches,
      heightInches: input.heightInches,
      minDpi: dims.dpi,
      bleedMarginPx,
      safeMarginPx,
      requireAlpha,
      label,
    });
    const storageKey = `calibration-grids/${contentHash}.png`;

    const existing = await this.objectStorage.getObject(storageKey);
    if (!existing) {
      const rendered = await this.renderer.renderCalibrationGrid({
        widthInches: input.widthInches,
        heightInches: input.heightInches,
        dpi: dims.dpi,
        bleedMarginPx,
        safeMarginPx,
        requireAlpha,
        label,
      });
      await this.objectStorage.putObjectIfAbsent({
        key: storageKey,
        body: rendered.pngBytes,
        contentType: 'image/png',
      });
    }

    return ok({
      contentHash,
      storageKey,
      imageUrl: `/v1/print-specs/calibration-grid/${contentHash}/image`,
      widthPx: dims.widthPx,
      heightPx: dims.heightPx,
      dpi: dims.dpi,
      requireAlpha,
    });
  }

  public async getImageBytes(
    contentHash: string,
  ): Promise<Result<{ readonly bytes: Uint8Array; readonly contentType: string; readonly etag: string }>> {
    const normalizedHash = contentHash.trim().toLowerCase();
    if (!CONTENT_HASH_RE.test(normalizedHash)) {
      return err(
        new DomainError('CALIBRATION_GRID_NOT_FOUND', `Calibration grid "${contentHash}" not found.`),
      );
    }
    const stored = await this.objectStorage.getObject(`calibration-grids/${normalizedHash}.png`);
    if (!stored) {
      return err(
        new DomainError('CALIBRATION_GRID_NOT_FOUND', `Calibration grid "${contentHash}" not found.`),
      );
    }
    return ok({
      bytes: stored.body,
      contentType: stored.contentType,
      etag: `"${normalizedHash}"`,
    });
  }
}

import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  StudioBlankBaseDto,
  UpdateStudioBlankCalibrationRequest,
} from '@cilqe/generated-types';
import { normalizeColorSlug } from '../../domain/entities/studio-blank-base.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';

export class UpdateStudioBlankCalibrationUseCase {
  public constructor(private readonly repository: StudioBlankBaseRepository) {}

  public async execute(
    id: string,
    patch: UpdateStudioBlankCalibrationRequest,
  ): Promise<Result<StudioBlankBaseDto>> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      return err(
        new DomainError('STUDIO_BLANK_NOT_FOUND', `StudioBlankBase ${id} was not found.`),
      );
    }

    const nextTintMode = patch.tintMode ?? existing.tintMode ?? 'RECOLOR';
    const nextColorSlug =
      patch.colorSlug !== undefined
        ? (normalizeColorSlug(undefined, patch.colorSlug ?? undefined) ?? null)
        : (existing.colorSlug ?? null);

    if (nextTintMode === 'NONE' && !nextColorSlug) {
      return err(
        new DomainError(
          'COLOR_SLUG_REQUIRED',
          'colorSlug is required when tintMode is NONE.',
        ),
      );
    }

    const updated: StudioBlankBaseDto = {
      ...existing,
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.textilePattern !== undefined ? { textilePattern: patch.textilePattern } : {}),
      colorSlug: nextColorSlug,
      tintMode: nextTintMode,
      ...(patch.printZone !== undefined ? { printZone: patch.printZone } : {}),
      ...(patch.geometryCalibration !== undefined
        ? { geometryCalibration: patch.geometryCalibration }
        : {}),
      calibrationVersion: (existing.calibrationVersion ?? 1) + 1,
      updatedAt: new Date().toISOString(),
    };

    await this.repository.update(updated);
    return ok(updated);
  }
}

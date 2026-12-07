import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';

export class DeleteStudioBlankBaseUseCase {
  public constructor(private readonly repository: StudioBlankBaseRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const deleted = await this.repository.delete(id);
    if (!deleted) {
      return err(
        new DomainError('STUDIO_BLANK_NOT_FOUND', `StudioBlankBase ${id} was not found.`),
      );
    }
    return ok(undefined);
  }
}

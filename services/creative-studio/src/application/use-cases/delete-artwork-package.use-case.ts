import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';

export class DeleteArtworkPackageUseCase {
  public constructor(private readonly repository: ArtworkPackageRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const deleted = await this.repository.delete(id);
    if (!deleted) {
      return err(
        new DomainError('ARTWORK_PACKAGE_NOT_FOUND', `ArtworkPackage ${id} was not found.`),
      );
    }
    return ok(undefined);
  }
}

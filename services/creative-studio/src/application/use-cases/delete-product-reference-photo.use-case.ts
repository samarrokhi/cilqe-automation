import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';

export class DeleteProductReferencePhotoUseCase {
  public constructor(private readonly repository: ProductReferencePhotoRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const deleted = await this.repository.deleteById(id);
    if (!deleted) {
      return err(
        new DomainError('REFERENCE_PHOTO_NOT_FOUND', `ProductReferencePhoto ${id} was not found.`),
      );
    }
    return ok(undefined);
  }
}

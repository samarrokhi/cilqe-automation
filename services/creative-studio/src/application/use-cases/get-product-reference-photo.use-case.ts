import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { ProductReferencePhotoDto } from '@cilqe/generated-types';
import type { ObjectStoragePort, StoredObjectData } from '../../domain/ports/object-storage.port.js';
import type { ProductReferencePhotoRepository } from '../../domain/ports/product-reference-photo.repository.js';

export class GetProductReferencePhotoUseCase {
  public constructor(
    private readonly repository: ProductReferencePhotoRepository,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(id: string): Promise<Result<ProductReferencePhotoDto>> {
    const photo = await this.repository.findById(id);
    if (!photo) {
      return err(
        new DomainError('REFERENCE_PHOTO_NOT_FOUND', `ProductReferencePhoto ${id} was not found.`),
      );
    }
    return ok(photo);
  }

  public async getImageBinary(id: string): Promise<
    Result<{
      readonly photo: ProductReferencePhotoDto;
      readonly object: StoredObjectData;
    }>
  > {
    const photo = await this.repository.findById(id);
    if (!photo) {
      return err(
        new DomainError('REFERENCE_PHOTO_NOT_FOUND', `ProductReferencePhoto ${id} was not found.`),
      );
    }
    const stored = await this.objectStorage.getObject(photo.storageKey);
    if (!stored) {
      return err(
        new DomainError(
          'REFERENCE_PHOTO_NOT_FOUND',
          `Binary for ProductReferencePhoto ${id} was not found in storage.`,
        ),
      );
    }
    return ok({ photo, object: stored });
  }
}

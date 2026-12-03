import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { ArtworkPackageDto } from '@cilqe/generated-types';
import type { ArtworkPackageRepository } from '../../domain/ports/artwork-package.repository.js';
import type { ObjectStoragePort, StoredObjectData } from '../../domain/ports/object-storage.port.js';

export class GetArtworkPackageUseCase {
  public constructor(
    private readonly repository: ArtworkPackageRepository,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(id: string): Promise<Result<ArtworkPackageDto>> {
    const pkg = await this.repository.findById(id);
    if (!pkg) {
      return err(
        new DomainError('ARTWORK_PACKAGE_NOT_FOUND', `ArtworkPackage ${id} was not found.`),
      );
    }
    return ok(pkg);
  }

  public async getBinary(
    id: string,
    variant: 'file' | 'thumbnail',
  ): Promise<Result<{ artwork: ArtworkPackageDto; object: StoredObjectData }>> {
    const pkg = await this.repository.findById(id);
    if (!pkg) {
      return err(
        new DomainError('ARTWORK_PACKAGE_NOT_FOUND', `ArtworkPackage ${id} was not found.`),
      );
    }
    const key = variant === 'thumbnail' ? pkg.thumbnailKey : pkg.storageKey;
    const obj = await this.objectStorage.getObject(key);
    if (!obj) {
      return err(
        new DomainError(
          'ARTWORK_ASSET_MISSING',
          `Stored ${variant} object for ArtworkPackage ${id} is missing.`,
        ),
      );
    }
    return ok({ artwork: pkg, object: obj });
  }
}

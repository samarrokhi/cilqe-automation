import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { MockupAssetDto } from '@cilqe/generated-types';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';
import type { ObjectStoragePort, StoredObjectData } from '../../domain/ports/object-storage.port.js';

export class GetMockupImageUseCase {
  public constructor(
    private readonly repository: MockupRepository,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(
    id: string,
  ): Promise<Result<{ mockup: MockupAssetDto; object: StoredObjectData }>> {
    const mockup = await this.repository.findMockupById(id);
    if (!mockup) {
      return err(new DomainError('MOCKUP_NOT_FOUND', `MockupAsset ${id} was not found.`));
    }
    const obj = await this.objectStorage.getObject(mockup.storageKey);
    if (!obj) {
      return err(
        new DomainError('MOCKUP_BINARY_MISSING', `Stored binary for MockupAsset ${id} is missing.`),
      );
    }
    return ok({ mockup, object: obj });
  }
}

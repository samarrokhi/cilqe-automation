import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { StudioBlankBaseDto } from '@cilqe/generated-types';
import { STUDIO_BLANK_BASES } from '../../domain/entities/studio-blank-base.js';
import type {
  ObjectStoragePort,
  StoredObjectData,
} from '../../domain/ports/object-storage.port.js';
import type { StudioBlankBaseRepository } from '../../domain/ports/studio-blank-base.repository.js';

export type BlankAssetLayer = 'base' | 'mask' | 'lighting' | 'displacement';

export class GetStudioBlankBaseUseCase {
  public constructor(
    private readonly repository: StudioBlankBaseRepository,
    private readonly objectStorage: ObjectStoragePort,
  ) {}

  public async execute(id: string): Promise<Result<StudioBlankBaseDto>> {
    const persisted = await this.repository.findById(id);
    if (persisted) return ok(persisted);

    const fallback = STUDIO_BLANK_BASES.find((b) => b.id === id);
    if (fallback) return ok(fallback);

    return err(
      new DomainError('STUDIO_BLANK_NOT_FOUND', `StudioBlankBase ${id} was not found.`),
    );
  }

  public async getLayerBinary(
    id: string,
    layer: BlankAssetLayer = 'base',
  ): Promise<Result<{ base: StudioBlankBaseDto; object: StoredObjectData }>> {
    const found = await this.execute(id);
    if (!found.ok) return found;

    const keys = found.value.assetPackKeys;
    if (!keys) {
      return err(
        new DomainError(
          'BLANK_ASSET_PACK_MISSING',
          `StudioBlankBase ${id} does not have a photo BlankAssetPack.`,
        ),
      );
    }

    const key =
      layer === 'mask'
        ? keys.maskImageKey
        : layer === 'lighting'
          ? keys.lightingMapKey
          : layer === 'displacement'
            ? keys.displacementMapKey
            : keys.baseImageKey;

    const object = await this.objectStorage.getObject(key);
    if (!object) {
      return err(
        new DomainError('BLANK_ASSET_OBJECT_MISSING', `BlankAssetPack object ${key} missing.`),
      );
    }

    return ok({ base: found.value, object });
  }
}

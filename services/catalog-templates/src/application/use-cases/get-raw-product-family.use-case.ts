import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { RawProductFamilyDto } from '@cilqe/generated-types';
import type { RawProductFamilyRepository } from '../../domain/ports/raw-product-family.repository.js';

export class GetRawProductFamilyUseCase {
  public constructor(private readonly repository: RawProductFamilyRepository) {}

  public async execute(id: string): Promise<Result<RawProductFamilyDto>> {
    const found = await this.repository.findById(id);
    if (!found) {
      return err(
        new DomainError(
          'FAMILY_NOT_FOUND',
          `Raw product family ${id} not found.`,
        ),
      );
    }
    return ok(found.toDto());
  }
}

import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { MockupRepository } from '../../domain/ports/mockup.repository.js';

export class DeleteMockupUseCase {
  public constructor(private readonly repository: MockupRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const deleted = await this.repository.deleteMockup(id);
    if (!deleted) {
      return err(new DomainError('MOCKUP_NOT_FOUND', `MockupAsset ${id} was not found.`));
    }
    return ok(undefined);
  }
}

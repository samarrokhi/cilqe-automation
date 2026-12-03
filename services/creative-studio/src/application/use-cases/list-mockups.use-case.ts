import type { MockupAssetDto } from '@cilqe/generated-types';
import type { ListMockupsQuery, MockupRepository } from '../../domain/ports/mockup.repository.js';

export class ListMockupsUseCase {
  public constructor(private readonly repository: MockupRepository) {}

  public async execute(query: ListMockupsQuery): Promise<MockupAssetDto[]> {
    return this.repository.listMockups(query);
  }
}

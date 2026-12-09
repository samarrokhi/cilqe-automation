import type { MockupAssetDto } from '@cilqe/generated-types';
import type { ListMockupsQuery, MockupRepository } from '../../domain/ports/mockup.repository.js';

export class ListMockupsUseCase {
  public constructor(private readonly repository: MockupRepository) {}

  public async execute(query: ListMockupsQuery): Promise<MockupAssetDto[]> {
    const items = await this.repository.listMockups(query);
    if (query.latestOnly && !query.jobId && items.length > 0) {
      const latestJobId = items[0]!.jobId;
      return items.filter((m) => m.jobId === latestJobId);
    }
    return items;
  }
}

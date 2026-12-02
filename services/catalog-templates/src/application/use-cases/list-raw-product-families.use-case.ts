import type { PaginatedRawProductFamiliesResponseDto } from '@cilqe/generated-types';
import type {
  RawProductFamilyFilter,
  RawProductFamilyRepository,
} from '../../domain/ports/raw-product-family.repository.js';

export class ListRawProductFamiliesUseCase {
  public constructor(private readonly repository: RawProductFamilyRepository) {}

  public async execute(
    filter?: RawProductFamilyFilter,
  ): Promise<PaginatedRawProductFamiliesResponseDto> {
    const page = await this.repository.findPage({
      ...filter,
      limit: filter?.limit ?? 50,
      offset: filter?.offset ?? 0,
    });
    return {
      items: page.items.map((f) => f.toDto()),
      total: page.total,
      limit: page.limit,
      offset: page.offset,
      hasMore: page.hasMore,
    };
  }
}

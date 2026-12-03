import type { PaginatedArtworkPackagesResponseDto } from '@cilqe/generated-types';
import type {
  ArtworkPackageRepository,
  ListArtworkPackagesQuery,
} from '../../domain/ports/artwork-package.repository.js';

export class ListArtworkPackagesUseCase {
  public constructor(private readonly repository: ArtworkPackageRepository) {}

  public async execute(
    query: ListArtworkPackagesQuery,
  ): Promise<PaginatedArtworkPackagesResponseDto> {
    return this.repository.list(query);
  }
}

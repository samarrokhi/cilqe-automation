import type { ArtworkPackageDto, PaginatedArtworkPackagesResponseDto } from '@cilqe/generated-types';

export interface ListArtworkPackagesQuery {
  readonly search?: string;
  readonly profileId?: string;
  readonly limit: number;
  readonly offset: number;
}

export interface StoredArtworkPackageRecord {
  readonly dto: ArtworkPackageDto;
  readonly idempotencyKey: string | null;
  readonly requestHash: string | null;
}

export interface ArtworkPackageRepository {
  findById(id: string): Promise<ArtworkPackageDto | null>;
  findByIdempotencyKey(idempotencyKey: string): Promise<StoredArtworkPackageRecord | null>;
  list(query: ListArtworkPackagesQuery): Promise<PaginatedArtworkPackagesResponseDto>;
  save(
    pkg: ArtworkPackageDto,
    meta: { idempotencyKey: string | null; requestHash: string | null },
  ): Promise<void>;
  delete(id: string): Promise<boolean>;
}

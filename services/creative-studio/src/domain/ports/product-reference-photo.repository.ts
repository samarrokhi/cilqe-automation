import type { ProductReferencePhotoDto, ReferencePhotoRole } from '@cilqe/generated-types';

export interface ListProductReferencePhotosQuery {
  readonly blankFamilyKey?: string;
  readonly view?: string;
  readonly ids?: readonly string[];
  readonly colorSlug?: string;
  readonly photoRole?: ReferencePhotoRole;
}

export interface StoredProductReferencePhotoRecord {
  readonly dto: ProductReferencePhotoDto;
  readonly idempotencyKey: string | null;
  readonly requestHash: string | null;
}

export interface ProductReferencePhotoRepository {
  list(query?: ListProductReferencePhotosQuery): Promise<ProductReferencePhotoDto[]>;
  findById(id: string): Promise<ProductReferencePhotoDto | null>;
  findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<StoredProductReferencePhotoRecord | null>;
  save(
    photo: ProductReferencePhotoDto,
    meta: {
      idempotencyKey: string | null;
      requestHash: string | null;
    },
  ): Promise<void>;
  deleteById(id: string): Promise<boolean>;
}

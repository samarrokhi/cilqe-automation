import type { ProductReferencePhotoDto } from '@cilqe/generated-types';
import type {
  ListProductReferencePhotosQuery,
  ProductReferencePhotoRepository,
} from '../../domain/ports/product-reference-photo.repository.js';

export class ListProductReferencePhotosUseCase {
  public constructor(private readonly repository: ProductReferencePhotoRepository) {}

  public async execute(
    query: ListProductReferencePhotosQuery = {},
  ): Promise<ProductReferencePhotoDto[]> {
    return this.repository.list(query);
  }
}

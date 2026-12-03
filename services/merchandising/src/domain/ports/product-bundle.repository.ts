import type { ProductBundle } from '../entities/product-bundle.js';

export interface ProductBundleFilter {
  readonly search?: string;
  readonly country?: string;
  readonly currency?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface ProductBundlePage {
  readonly items: ProductBundle[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly hasMore: boolean;
}

export interface ProductBundleRepository {
  findPage(filter?: ProductBundleFilter): Promise<ProductBundlePage>;
  findById(id: string): Promise<ProductBundle | null>;
  save(bundle: ProductBundle): Promise<void>;
  deleteById(id: string): Promise<boolean>;
}

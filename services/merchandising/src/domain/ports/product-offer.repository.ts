import type { ProductOffer } from '../entities/product-offer.js';

export interface ProductOfferFilter {
  readonly search?: string;
  readonly country?: string;
  readonly currency?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface ProductOfferPage {
  readonly items: ProductOffer[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly hasMore: boolean;
}

export interface ProductOfferRepository {
  findPage(filter?: ProductOfferFilter): Promise<ProductOfferPage>;
  findById(id: string): Promise<ProductOffer | null>;
  save(offer: ProductOffer): Promise<void>;
  deleteById(id: string): Promise<boolean>;
}

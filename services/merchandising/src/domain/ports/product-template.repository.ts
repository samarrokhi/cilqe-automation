import type { CilqeProductTemplateStatus } from '@cilqe/generated-types';
import type { CilqeProductTemplate } from '../entities/product-template.js';

export interface ProductTemplateFilter {
  readonly status?: CilqeProductTemplateStatus;
  readonly q?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface ProductTemplatePage {
  readonly items: readonly CilqeProductTemplate[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly hasMore: boolean;
}

export interface StoredProductTemplateRecord {
  readonly template: CilqeProductTemplate;
  readonly idempotencyKey: string | null;
  readonly requestHash: string | null;
}

export interface ProductTemplateRepository {
  findPage(filter?: ProductTemplateFilter): Promise<ProductTemplatePage>;
  findById(id: string): Promise<CilqeProductTemplate | null>;
  findByIdempotencyKey(idempotencyKey: string): Promise<StoredProductTemplateRecord | null>;
  save(
    template: CilqeProductTemplate,
    meta?: {
      idempotencyKey?: string | null;
      requestHash?: string | null;
    },
  ): Promise<void>;
  deleteById(id: string): Promise<boolean>;
}

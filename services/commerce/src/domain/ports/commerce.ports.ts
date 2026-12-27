import type {
  ProductDraftDto,
  ProviderMode,
  PublishJobDto,
  PublishReceiptDto,
  PublishTargetStatus,
  ShopifyVariantBindingDto,
} from '@cilqe/generated-types';
import type { DomainResult } from '../entities/publish-policy.js';

export interface HasherPort {
  sha256Hex(input: string): string;
}

export interface IdGeneratorPort {
  nextId(prefix: string): string;
}

export interface ClockPort {
  nowIso(): string;
}

export interface StoredPublishJobRecord {
  readonly job: PublishJobDto;
  readonly requestHash: string;
}

export interface ListReceiptsFilter {
  readonly offerId?: string | undefined;
  readonly productDraftId?: string | undefined;
  readonly limit: number;
  readonly offset: number;
}

export interface ListBindingsFilter {
  readonly offerId?: string | undefined;
  readonly shopifyProductId?: string | undefined;
}

export interface PaginatedResult<T> {
  readonly items: T[];
  readonly total: number;
}

export interface CommerceRepository {
  findJobByIdempotencyKey(provider: string, key: string): Promise<StoredPublishJobRecord | null>;
  saveJob(job: PublishJobDto, requestHash: string): Promise<void>;
  getJobById(jobId: string): Promise<PublishJobDto | null>;
  saveReceiptAndBindings(
    job: PublishJobDto,
    receipt: PublishReceiptDto,
    bindings: readonly ShopifyVariantBindingDto[],
  ): Promise<void>;
  listReceipts(filter: ListReceiptsFilter): Promise<PaginatedResult<PublishReceiptDto>>;
  getReceiptById(id: string): Promise<PublishReceiptDto | null>;
  listBindings(filter: ListBindingsFilter): Promise<ShopifyVariantBindingDto[]>;
}

export interface PreparedVariantInput {
  readonly externalProductUid: string;
  readonly sku: string;
  readonly title: string;
  readonly retailPriceCents: number;
  readonly colorName: string;
  readonly sizeName: string;
  readonly colorHex: string | null;
  readonly placementsJson: string;
  readonly artworkContentHash: string;
}

export interface ShopifyPublishCommand {
  readonly draft: ProductDraftDto;
  readonly targetStatus: PublishTargetStatus;
  readonly providerMode: ProviderMode;
  readonly dryRun: boolean;
  readonly idempotencyKey: string;
  readonly variants: readonly PreparedVariantInput[];
  readonly mockupDataUrls?: Readonly<Record<string, string>> | undefined;
}

export interface ShopifyPublishResult {
  readonly shopifyStoreDomain: string;
  readonly shopifyProductId: string;
  readonly shopifyAdminUrl: string;
  readonly handle: string;
  readonly status: PublishTargetStatus;
  readonly uploadedMediaCount: number;
  readonly variants: ReadonlyArray<{
    readonly externalProductUid: string;
    readonly sku: string;
    readonly shopifyVariantId: string;
  }>;
}

export interface ShopifyPublisherPort {
  publishProduct(cmd: ShopifyPublishCommand): Promise<DomainResult<ShopifyPublishResult>>;
}

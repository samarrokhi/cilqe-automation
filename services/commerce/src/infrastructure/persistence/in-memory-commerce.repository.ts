import type {
  PublishJobDto,
  PublishReceiptDto,
  ShopifyVariantBindingDto,
} from '@cilqe/generated-types';
import type {
  CommerceRepository,
  ListBindingsFilter,
  ListReceiptsFilter,
  PaginatedResult,
  StoredPublishJobRecord,
} from '../../domain/ports/commerce.ports.js';

export class InMemoryCommerceRepository implements CommerceRepository {
  private readonly jobs = new Map<string, StoredPublishJobRecord>();
  private readonly idempotencyIndex = new Map<string, string>();
  private readonly receipts = new Map<string, PublishReceiptDto>();
  private readonly bindings = new Map<string, ShopifyVariantBindingDto>();

  async findJobByIdempotencyKey(
    provider: string,
    key: string,
  ): Promise<StoredPublishJobRecord | null> {
    const jobId = this.idempotencyIndex.get(`${provider}:${key}`);
    if (!jobId) return null;
    return this.jobs.get(jobId) ?? null;
  }

  async saveJob(job: PublishJobDto, requestHash: string): Promise<void> {
    this.jobs.set(job.jobId, { job, requestHash });
    this.idempotencyIndex.set(`${job.provider}:${job.idempotencyKey}`, job.jobId);
  }

  async getJobById(jobId: string): Promise<PublishJobDto | null> {
    return this.jobs.get(jobId)?.job ?? null;
  }

  async saveReceiptAndBindings(
    job: PublishJobDto,
    receipt: PublishReceiptDto,
    bindings: readonly ShopifyVariantBindingDto[],
  ): Promise<void> {
    const existing = this.jobs.get(job.jobId);
    this.jobs.set(job.jobId, { job, requestHash: existing?.requestHash ?? '' });
    this.receipts.set(receipt.id, receipt);
    for (const b of bindings) {
      const uniqueKey = `${b.shopifyStoreDomain}:${b.offerId}:${b.externalProductUid}`;
      this.bindings.set(uniqueKey, b);
    }
  }

  async listReceipts(filter: ListReceiptsFilter): Promise<PaginatedResult<PublishReceiptDto>> {
    let rows = [...this.receipts.values()];
    if (filter.offerId) rows = rows.filter((r) => r.offerId === filter.offerId);
    if (filter.productDraftId) {
      rows = rows.filter((r) => r.productDraftId === filter.productDraftId);
    }
    rows.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    return {
      total: rows.length,
      items: rows.slice(filter.offset, filter.offset + filter.limit),
    };
  }

  async getReceiptById(id: string): Promise<PublishReceiptDto | null> {
    return this.receipts.get(id) ?? null;
  }

  async listBindings(filter: ListBindingsFilter): Promise<ShopifyVariantBindingDto[]> {
    let rows = [...this.bindings.values()];
    if (filter.offerId) rows = rows.filter((b) => b.offerId === filter.offerId);
    if (filter.shopifyProductId) {
      rows = rows.filter((b) => b.shopifyProductId === filter.shopifyProductId);
    }
    return rows.sort((a, b) => a.sku.localeCompare(b.sku));
  }
}

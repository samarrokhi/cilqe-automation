import type {
  PublishJobDto,
  PublishReceiptDto,
  ShopifyVariantBindingDto,
} from '@cilqe/generated-types';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  CommerceRepository,
  ListBindingsFilter,
  ListReceiptsFilter,
  PaginatedResult,
  StoredPublishJobRecord,
} from '../../domain/ports/commerce.ports.js';
import type * as schema from './schema.js';
import {
  publishJobsTable,
  publishReceiptsTable,
  shopifyVariantBindingsTable,
} from './schema.js';

function rowToJob(row: typeof publishJobsTable.$inferSelect): PublishJobDto {
  return {
    jobId: row.jobId,
    workflowId: row.workflowId,
    provider: row.provider,
    idempotencyKey: row.idempotencyKey,
    offerId: row.offerId,
    productDraftId: row.productDraftId,
    reviewId: row.reviewId,
    reviewVersion: row.reviewVersion,
    contentHash: row.contentHash,
    targetStatus: row.targetStatus,
    providerMode: row.providerMode,
    dryRun: row.dryRun,
    status: row.status,
    receiptId: row.receiptId,
    errorCode: row.errorCode,
    errorMessage: row.errorMessage,
    requestedBy: row.requestedBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToReceipt(row: typeof publishReceiptsTable.$inferSelect): PublishReceiptDto {
  return {
    id: row.id,
    jobId: row.jobId,
    provider: row.provider,
    providerMode: row.providerMode,
    dryRun: row.dryRun,
    shopifyStoreDomain: row.shopifyStoreDomain,
    shopifyProductId: row.shopifyProductId,
    shopifyAdminUrl: row.shopifyAdminUrl,
    handle: row.handle,
    status: row.status,
    targetStatus: row.targetStatus,
    offerId: row.offerId,
    productDraftId: row.productDraftId,
    reviewId: row.reviewId,
    reviewVersion: row.reviewVersion,
    contentHash: row.contentHash,
    idempotencyKey: row.idempotencyKey,
    uploadedMediaCount: row.uploadedMediaCount,
    variantCount: row.variantCount,
    publishedBy: row.publishedBy,
    publishedAt: row.publishedAt,
  };
}

function rowToBinding(
  row: typeof shopifyVariantBindingsTable.$inferSelect,
): ShopifyVariantBindingDto {
  return {
    id: row.id,
    shopifyStoreDomain: row.shopifyStoreDomain,
    shopifyProductId: row.shopifyProductId,
    shopifyVariantId: row.shopifyVariantId,
    sku: row.sku,
    offerId: row.offerId,
    productDraftId: row.productDraftId,
    externalProductUid: row.externalProductUid,
    placementsJson: row.placementsJson,
    artworkContentHash: row.artworkContentHash,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleCommerceRepository implements CommerceRepository {
  constructor(private readonly db: NodePgDatabase<typeof schema>) {}

  async findJobByIdempotencyKey(
    provider: string,
    key: string,
  ): Promise<StoredPublishJobRecord | null> {
    const [row] = await this.db
      .select()
      .from(publishJobsTable)
      .where(
        and(
          eq(publishJobsTable.provider, provider as 'shopify'),
          eq(publishJobsTable.idempotencyKey, key),
        ),
      )
      .limit(1);
    return row ? { job: rowToJob(row), requestHash: row.requestHash } : null;
  }

  async saveJob(job: PublishJobDto, requestHash: string): Promise<void> {
    await this.db
      .insert(publishJobsTable)
      .values({
        jobId: job.jobId,
        workflowId: job.workflowId,
        provider: job.provider,
        idempotencyKey: job.idempotencyKey,
        requestHash,
        offerId: job.offerId,
        productDraftId: job.productDraftId,
        reviewId: job.reviewId,
        reviewVersion: job.reviewVersion,
        contentHash: job.contentHash,
        targetStatus: job.targetStatus,
        providerMode: job.providerMode,
        dryRun: job.dryRun,
        status: job.status,
        receiptId: job.receiptId ?? null,
        errorCode: job.errorCode ?? null,
        errorMessage: job.errorMessage ?? null,
        requestedBy: job.requestedBy,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
      })
      .onConflictDoUpdate({
        target: publishJobsTable.jobId,
        set: {
          status: job.status,
          receiptId: job.receiptId ?? null,
          errorCode: job.errorCode ?? null,
          errorMessage: job.errorMessage ?? null,
          updatedAt: job.updatedAt,
        },
      });
  }

  async getJobById(jobId: string): Promise<PublishJobDto | null> {
    const [row] = await this.db
      .select()
      .from(publishJobsTable)
      .where(eq(publishJobsTable.jobId, jobId))
      .limit(1);
    return row ? rowToJob(row) : null;
  }

  async saveReceiptAndBindings(
    job: PublishJobDto,
    receipt: PublishReceiptDto,
    bindings: readonly ShopifyVariantBindingDto[],
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(publishJobsTable)
        .set({
          status: job.status,
          receiptId: job.receiptId ?? null,
          updatedAt: job.updatedAt,
        })
        .where(eq(publishJobsTable.jobId, job.jobId));

      await tx.insert(publishReceiptsTable).values({
        id: receipt.id,
        jobId: receipt.jobId,
        provider: receipt.provider,
        providerMode: receipt.providerMode,
        dryRun: receipt.dryRun,
        shopifyStoreDomain: receipt.shopifyStoreDomain,
        shopifyProductId: receipt.shopifyProductId,
        shopifyAdminUrl: receipt.shopifyAdminUrl,
        handle: receipt.handle,
        status: receipt.status,
        targetStatus: receipt.targetStatus,
        offerId: receipt.offerId,
        productDraftId: receipt.productDraftId,
        reviewId: receipt.reviewId,
        reviewVersion: receipt.reviewVersion,
        contentHash: receipt.contentHash,
        idempotencyKey: receipt.idempotencyKey,
        uploadedMediaCount: receipt.uploadedMediaCount,
        variantCount: receipt.variantCount,
        publishedBy: receipt.publishedBy,
        publishedAt: receipt.publishedAt,
      });

      for (const b of bindings) {
        await tx
          .insert(shopifyVariantBindingsTable)
          .values({
            id: b.id,
            shopifyStoreDomain: b.shopifyStoreDomain,
            shopifyProductId: b.shopifyProductId,
            shopifyVariantId: b.shopifyVariantId,
            sku: b.sku,
            offerId: b.offerId,
            productDraftId: b.productDraftId,
            externalProductUid: b.externalProductUid,
            placementsJson: b.placementsJson,
            artworkContentHash: b.artworkContentHash,
            createdAt: b.createdAt,
            updatedAt: b.updatedAt,
          })
          .onConflictDoUpdate({
            target: [
              shopifyVariantBindingsTable.shopifyStoreDomain,
              shopifyVariantBindingsTable.offerId,
              shopifyVariantBindingsTable.externalProductUid,
            ],
            set: {
              shopifyProductId: b.shopifyProductId,
              shopifyVariantId: b.shopifyVariantId,
              sku: b.sku,
              productDraftId: b.productDraftId,
              placementsJson: b.placementsJson,
              artworkContentHash: b.artworkContentHash,
              updatedAt: b.updatedAt,
            },
          });
      }
    });
  }

  async listReceipts(filter: ListReceiptsFilter): Promise<PaginatedResult<PublishReceiptDto>> {
    const conditions = [];
    if (filter.offerId) conditions.push(eq(publishReceiptsTable.offerId, filter.offerId));
    if (filter.productDraftId) {
      conditions.push(eq(publishReceiptsTable.productDraftId, filter.productDraftId));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.db
      .select()
      .from(publishReceiptsTable)
      .where(whereClause)
      .orderBy(desc(publishReceiptsTable.publishedAt))
      .limit(filter.limit)
      .offset(filter.offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(publishReceiptsTable)
      .where(whereClause);

    return { items: rows.map(rowToReceipt), total: countRow?.count ?? 0 };
  }

  async getReceiptById(id: string): Promise<PublishReceiptDto | null> {
    const [row] = await this.db
      .select()
      .from(publishReceiptsTable)
      .where(eq(publishReceiptsTable.id, id))
      .limit(1);
    return row ? rowToReceipt(row) : null;
  }

  async listBindings(filter: ListBindingsFilter): Promise<ShopifyVariantBindingDto[]> {
    const conditions = [];
    if (filter.offerId) conditions.push(eq(shopifyVariantBindingsTable.offerId, filter.offerId));
    if (filter.shopifyProductId) {
      conditions.push(eq(shopifyVariantBindingsTable.shopifyProductId, filter.shopifyProductId));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.db
      .select()
      .from(shopifyVariantBindingsTable)
      .where(whereClause)
      .orderBy(asc(shopifyVariantBindingsTable.sku));

    return rows.map(rowToBinding);
  }
}

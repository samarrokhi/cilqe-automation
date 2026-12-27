import type { ProviderMode, PublishJobStatus, PublishTargetStatus } from '@cilqe/generated-types';
import {
  boolean,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const commerceSchema = pgSchema('commerce');

export const publishJobsTable = commerceSchema.table(
  'publish_jobs',
  {
    jobId: text('job_id').primaryKey(),
    workflowId: text('workflow_id').notNull(),
    provider: text('provider').$type<'shopify'>().notNull().default('shopify'),
    idempotencyKey: text('idempotency_key').notNull(),
    requestHash: text('request_hash').notNull(),
    offerId: text('offer_id').notNull(),
    productDraftId: text('product_draft_id').notNull(),
    reviewId: text('review_id').notNull(),
    reviewVersion: integer('review_version').notNull(),
    contentHash: text('content_hash').notNull(),
    targetStatus: text('target_status').$type<PublishTargetStatus>().notNull(),
    providerMode: text('provider_mode').$type<ProviderMode>().notNull(),
    dryRun: boolean('dry_run').notNull().default(true),
    status: text('status').$type<PublishJobStatus>().notNull(),
    receiptId: text('receipt_id'),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    requestedBy: text('requested_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (table) => [
    uniqueIndex('uq_commerce_publish_jobs_provider_idempotency').on(
      table.provider,
      table.idempotencyKey,
    ),
    index('idx_commerce_publish_jobs_offer_id').on(table.offerId),
  ],
);

export const publishReceiptsTable = commerceSchema.table(
  'publish_receipts',
  {
    id: text('id').primaryKey(),
    jobId: text('job_id')
      .notNull()
      .references(() => publishJobsTable.jobId, { onDelete: 'cascade' }),
    provider: text('provider').$type<'shopify'>().notNull().default('shopify'),
    providerMode: text('provider_mode').$type<ProviderMode>().notNull(),
    dryRun: boolean('dry_run').notNull().default(true),
    shopifyStoreDomain: text('shopify_store_domain').notNull(),
    shopifyProductId: text('shopify_product_id').notNull(),
    shopifyAdminUrl: text('shopify_admin_url').notNull(),
    handle: text('handle').notNull(),
    status: text('status').$type<PublishTargetStatus>().notNull(),
    targetStatus: text('target_status').$type<PublishTargetStatus>().notNull(),
    offerId: text('offer_id').notNull(),
    productDraftId: text('product_draft_id').notNull(),
    reviewId: text('review_id').notNull(),
    reviewVersion: integer('review_version').notNull(),
    contentHash: text('content_hash').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    uploadedMediaCount: integer('uploaded_media_count').notNull().default(0),
    variantCount: integer('variant_count').notNull(),
    publishedBy: text('published_by').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (table) => [index('idx_commerce_publish_receipts_offer_id').on(table.offerId)],
);

export const shopifyVariantBindingsTable = commerceSchema.table(
  'shopify_variant_bindings',
  {
    id: text('id').primaryKey(),
    shopifyStoreDomain: text('shopify_store_domain').notNull(),
    shopifyProductId: text('shopify_product_id').notNull(),
    shopifyVariantId: text('shopify_variant_id').notNull(),
    sku: text('sku').notNull(),
    offerId: text('offer_id').notNull(),
    productDraftId: text('product_draft_id').notNull(),
    externalProductUid: text('external_product_uid').notNull(),
    placementsJson: text('placements_json').notNull(),
    artworkContentHash: text('artwork_content_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (table) => [
    uniqueIndex('uq_commerce_variant_bindings_offer_uid').on(
      table.shopifyStoreDomain,
      table.offerId,
      table.externalProductUid,
    ),
    index('idx_commerce_variant_bindings_product_id').on(table.shopifyProductId),
  ],
);

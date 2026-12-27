import type {
  MarginSummaryDto,
  OfferCreativeBindingDto,
  OfferPricingConfigDto,
  OfferVariantSnapshotDto,
  PublishingEligibility,
  RejectionReasonCode,
  ReviewDecisionSource,
  ReviewDecisionType,
  ReviewStatus,
  StorefrontListingCopyDto,
} from '@cilqe/generated-types';
import { index, integer, jsonb, pgSchema, text, timestamp } from 'drizzle-orm/pg-core';

export const hitlSchema = pgSchema('hitl');

export const productDraftsTable = hitlSchema.table(
  'product_drafts',
  {
    id: text('id').primaryKey(),
    offerId: text('offer_id').notNull(),
    productTemplateId: text('product_template_id'),
    version: integer('version').notNull().default(1),
    contentHash: text('content_hash').notNull(),
    reviewId: text('review_id').notNull(),
    reviewStatus: text('review_status').$type<ReviewStatus>().notNull().default('PENDING_REVIEW'),
    title: text('title').notNull(),
    listingCopyJson: jsonb('listing_copy_json').$type<StorefrontListingCopyDto>().notNull(),
    country: text('country').notNull(),
    currency: text('currency').notNull(),
    familyName: text('family_name'),
    brand: text('brand'),
    variantsJson: jsonb('variants_json').$type<OfferVariantSnapshotDto[]>().notNull(),
    pricingJson: jsonb('pricing_json').$type<OfferPricingConfigDto>().notNull(),
    marginSummaryJson: jsonb('margin_summary_json').$type<MarginSummaryDto>().notNull(),
    creativeBindingJson: jsonb('creative_binding_json').$type<OfferCreativeBindingDto>().notNull(),
    publishingEligibility: text('publishing_eligibility').$type<PublishingEligibility>().notNull(),
    unverifiedWarningsJson: jsonb('unverified_warnings_json').$type<string[]>().notNull().default([]),
    skuPrefix: text('sku_prefix').notNull(),
    seoWarningsJson: jsonb('seo_warnings_json').$type<string[]>().notNull().default([]),
    idempotencyKey: text('idempotency_key').unique(),
    requestHash: text('request_hash'),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (table) => [index('idx_hitl_product_drafts_offer_id').on(table.offerId)],
);

export const reviewItemsTable = hitlSchema.table(
  'review_items',
  {
    reviewId: text('review_id').primaryKey(),
    draftId: text('draft_id')
      .notNull()
      .references(() => productDraftsTable.id, { onDelete: 'cascade' }),
    offerId: text('offer_id').notNull(),
    title: text('title').notNull(),
    currentVersion: integer('current_version').notNull().default(1),
    currentContentHash: text('current_content_hash').notNull(),
    status: text('status').$type<ReviewStatus>().notNull().default('PENDING_REVIEW'),
    triagePriority: integer('triage_priority').notNull(),
    publishingEligibility: text('publishing_eligibility').$type<PublishingEligibility>().notNull(),
    minMarginBps: integer('min_margin_bps').notNull(),
    submittedBy: text('submitted_by').notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true, mode: 'string' }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (table) => [index('idx_hitl_review_items_triage').on(table.triagePriority, table.submittedAt)],
);

export const reviewDecisionsTable = hitlSchema.table(
  'review_decisions',
  {
    id: text('id').primaryKey(),
    reviewId: text('review_id')
      .notNull()
      .references(() => reviewItemsTable.reviewId, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    contentHash: text('content_hash').notNull(),
    decision: text('decision').$type<ReviewDecisionType>().notNull(),
    source: text('source').$type<ReviewDecisionSource>().notNull().default('DASHBOARD'),
    reasonCodesJson: jsonb('reason_codes_json').$type<RejectionReasonCode[]>().notNull().default([]),
    notes: text('notes'),
    reviewerId: text('reviewer_id').notNull(),
    reviewerRolesJson: jsonb('reviewer_roles_json').$type<string[]>().notNull().default([]),
    dwellMs: integer('dwell_ms'),
    decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'string' }).notNull(),
  },
  (table) => [index('idx_hitl_review_decisions_review_id').on(table.reviewId, table.decidedAt)],
);

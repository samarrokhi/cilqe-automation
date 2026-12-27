import type {
  ProductDraftDto,
  ReviewDecisionDto,
  ReviewDetailDto,
  ReviewItemDto,
} from '@cilqe/generated-types';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  ListDraftsFilter,
  ListReviewsFilter,
  PaginatedResult,
  StagingHitlRepository,
  StoredProductDraftRecord,
} from '../../domain/ports/staging-hitl.repository.js';
import type * as schema from './schema.js';
import { productDraftsTable, reviewDecisionsTable, reviewItemsTable } from './schema.js';

function rowToDraft(row: typeof productDraftsTable.$inferSelect): ProductDraftDto {
  return {
    id: row.id,
    offerId: row.offerId,
    productTemplateId: row.productTemplateId,
    version: row.version,
    contentHash: row.contentHash,
    reviewId: row.reviewId,
    reviewStatus: row.reviewStatus,
    title: row.title,
    listingCopy: row.listingCopyJson,
    country: row.country,
    currency: row.currency,
    familyName: row.familyName,
    brand: row.brand,
    variants: row.variantsJson as ProductDraftDto['variants'],
    pricing: row.pricingJson,
    marginSummary: row.marginSummaryJson,
    creativeBinding: row.creativeBindingJson,
    publishingEligibility: row.publishingEligibility,
    unverifiedPrintSpecWarnings: row.unverifiedWarningsJson,
    skuPrefix: row.skuPrefix,
    seoWarnings: row.seoWarningsJson,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToReview(row: typeof reviewItemsTable.$inferSelect): ReviewItemDto {
  return {
    reviewId: row.reviewId,
    draftId: row.draftId,
    offerId: row.offerId,
    title: row.title,
    currentVersion: row.currentVersion,
    currentContentHash: row.currentContentHash,
    status: row.status,
    triagePriority: row.triagePriority,
    publishingEligibility: row.publishingEligibility,
    minMarginBps: row.minMarginBps,
    submittedBy: row.submittedBy,
    submittedAt: row.submittedAt,
    updatedAt: row.updatedAt,
  };
}

function rowToDecision(row: typeof reviewDecisionsTable.$inferSelect): ReviewDecisionDto {
  return {
    id: row.id,
    reviewId: row.reviewId,
    version: row.version,
    contentHash: row.contentHash,
    decision: row.decision,
    source: row.source,
    reasonCodes: row.reasonCodesJson,
    notes: row.notes,
    reviewerId: row.reviewerId,
    reviewerRoles: row.reviewerRolesJson,
    dwellMs: row.dwellMs,
    decidedAt: row.decidedAt,
  };
}

export class DrizzleStagingHitlRepository implements StagingHitlRepository {
  constructor(private readonly db: NodePgDatabase<typeof schema>) {}

  async findDraftByIdempotencyKey(key: string): Promise<StoredProductDraftRecord | null> {
    const [row] = await this.db
      .select()
      .from(productDraftsTable)
      .where(eq(productDraftsTable.idempotencyKey, key))
      .limit(1);
    if (!row) return null;
    return {
      draft: rowToDraft(row),
      idempotencyKey: row.idempotencyKey,
      requestHash: row.requestHash,
    };
  }

  async createDraftAndReview(
    draft: ProductDraftDto,
    review: ReviewItemDto,
    idempotencyKey: string | null,
    requestHash: string | null,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.insert(productDraftsTable).values({
        id: draft.id,
        offerId: draft.offerId,
        productTemplateId: draft.productTemplateId ?? null,
        version: draft.version,
        contentHash: draft.contentHash,
        reviewId: draft.reviewId,
        reviewStatus: draft.reviewStatus,
        title: draft.title,
        listingCopyJson: draft.listingCopy,
        country: draft.country,
        currency: draft.currency,
        familyName: draft.familyName ?? null,
        brand: draft.brand ?? null,
        variantsJson: draft.variants,
        pricingJson: draft.pricing,
        marginSummaryJson: draft.marginSummary,
        creativeBindingJson: draft.creativeBinding,
        publishingEligibility: draft.publishingEligibility,
        unverifiedWarningsJson: draft.unverifiedPrintSpecWarnings,
        skuPrefix: draft.skuPrefix,
        seoWarningsJson: draft.seoWarnings,
        idempotencyKey,
        requestHash,
        createdBy: draft.createdBy,
        createdAt: draft.createdAt,
        updatedAt: draft.updatedAt,
      });

      await tx.insert(reviewItemsTable).values({
        reviewId: review.reviewId,
        draftId: review.draftId,
        offerId: review.offerId,
        title: review.title,
        currentVersion: review.currentVersion,
        currentContentHash: review.currentContentHash,
        status: review.status,
        triagePriority: review.triagePriority,
        publishingEligibility: review.publishingEligibility,
        minMarginBps: review.minMarginBps,
        submittedBy: review.submittedBy,
        submittedAt: review.submittedAt,
        updatedAt: review.updatedAt,
      });
    });
  }

  async getDraftById(id: string): Promise<ProductDraftDto | null> {
    const [row] = await this.db
      .select()
      .from(productDraftsTable)
      .where(eq(productDraftsTable.id, id))
      .limit(1);
    return row ? rowToDraft(row) : null;
  }

  async listDrafts(filter: ListDraftsFilter): Promise<PaginatedResult<ProductDraftDto>> {
    const conditions = [];
    if (filter.offerId) conditions.push(eq(productDraftsTable.offerId, filter.offerId));
    if (filter.status) conditions.push(eq(productDraftsTable.reviewStatus, filter.status));
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.db
      .select()
      .from(productDraftsTable)
      .where(whereClause)
      .orderBy(desc(productDraftsTable.updatedAt))
      .limit(filter.limit)
      .offset(filter.offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(productDraftsTable)
      .where(whereClause);

    return { items: rows.map(rowToDraft), total: countRow?.count ?? 0 };
  }

  async updateDraftAndResetReview(draft: ProductDraftDto, review: ReviewItemDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(productDraftsTable)
        .set({
          title: draft.title,
          listingCopyJson: draft.listingCopy,
          skuPrefix: draft.skuPrefix,
          version: draft.version,
          contentHash: draft.contentHash,
          reviewStatus: draft.reviewStatus,
          seoWarningsJson: draft.seoWarnings,
          updatedAt: draft.updatedAt,
        })
        .where(eq(productDraftsTable.id, draft.id));

      await tx
        .update(reviewItemsTable)
        .set({
          title: review.title,
          currentVersion: review.currentVersion,
          currentContentHash: review.currentContentHash,
          status: review.status,
          updatedAt: review.updatedAt,
        })
        .where(eq(reviewItemsTable.reviewId, review.reviewId));
    });
  }

  async listReviews(filter: ListReviewsFilter): Promise<PaginatedResult<ReviewItemDto>> {
    const conditions = [];
    if (filter.status) conditions.push(eq(reviewItemsTable.status, filter.status));
    if (filter.eligibility) {
      conditions.push(eq(reviewItemsTable.publishingEligibility, filter.eligibility));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await this.db
      .select()
      .from(reviewItemsTable)
      .where(whereClause)
      .orderBy(asc(reviewItemsTable.triagePriority), asc(reviewItemsTable.submittedAt))
      .limit(filter.limit)
      .offset(filter.offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(reviewItemsTable)
      .where(whereClause);

    return { items: rows.map(rowToReview), total: countRow?.count ?? 0 };
  }

  async getReviewById(reviewId: string): Promise<ReviewItemDto | null> {
    const [row] = await this.db
      .select()
      .from(reviewItemsTable)
      .where(eq(reviewItemsTable.reviewId, reviewId))
      .limit(1);
    return row ? rowToReview(row) : null;
  }

  async getReviewDetail(reviewId: string): Promise<ReviewDetailDto | null> {
    const [reviewRow] = await this.db
      .select()
      .from(reviewItemsTable)
      .where(eq(reviewItemsTable.reviewId, reviewId))
      .limit(1);
    if (!reviewRow) return null;

    const [draftRow] = await this.db
      .select()
      .from(productDraftsTable)
      .where(eq(productDraftsTable.id, reviewRow.draftId))
      .limit(1);
    if (!draftRow) return null;

    const decisionRows = await this.db
      .select()
      .from(reviewDecisionsTable)
      .where(eq(reviewDecisionsTable.reviewId, reviewId))
      .orderBy(desc(reviewDecisionsTable.decidedAt));

    return {
      review: rowToReview(reviewRow),
      draft: rowToDraft(draftRow),
      decisions: decisionRows.map(rowToDecision),
    };
  }

  async listAllDecisions(): Promise<ReviewDecisionDto[]> {
    const rows = await this.db
      .select()
      .from(reviewDecisionsTable)
      .orderBy(desc(reviewDecisionsTable.decidedAt));
    return rows.map(rowToDecision);
  }

  async recordDecision(
    review: ReviewItemDto,
    draft: ProductDraftDto,
    decision: ReviewDecisionDto,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(productDraftsTable)
        .set({
          title: draft.title,
          listingCopyJson: draft.listingCopy,
          skuPrefix: draft.skuPrefix,
          version: draft.version,
          contentHash: draft.contentHash,
          reviewStatus: draft.reviewStatus,
          seoWarningsJson: draft.seoWarnings,
          updatedAt: draft.updatedAt,
        })
        .where(eq(productDraftsTable.id, draft.id));

      await tx
        .update(reviewItemsTable)
        .set({
          title: review.title,
          currentVersion: review.currentVersion,
          currentContentHash: review.currentContentHash,
          status: review.status,
          updatedAt: review.updatedAt,
        })
        .where(eq(reviewItemsTable.reviewId, review.reviewId));

      await tx.insert(reviewDecisionsTable).values({
        id: decision.id,
        reviewId: decision.reviewId,
        version: decision.version,
        contentHash: decision.contentHash,
        decision: decision.decision,
        source: decision.source,
        reasonCodesJson: decision.reasonCodes,
        notes: decision.notes ?? null,
        reviewerId: decision.reviewerId,
        reviewerRolesJson: decision.reviewerRoles,
        dwellMs: decision.dwellMs ?? null,
        decidedAt: decision.decidedAt,
      });
    });
  }
}

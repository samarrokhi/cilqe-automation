import type {
  ProductDraftDto,
  ReviewDecisionDto,
  ReviewDetailDto,
  ReviewItemDto,
} from '@cilqe/generated-types';
import type {
  ListDraftsFilter,
  ListReviewsFilter,
  PaginatedResult,
  StagingHitlRepository,
  StoredProductDraftRecord,
} from '../../domain/ports/staging-hitl.repository.js';

export class InMemoryStagingHitlRepository implements StagingHitlRepository {
  private readonly drafts = new Map<string, StoredProductDraftRecord>();
  private readonly idempotencyIndex = new Map<string, string>();
  private readonly reviews = new Map<string, ReviewItemDto>();
  private readonly decisions = new Map<string, ReviewDecisionDto[]>();

  async findDraftByIdempotencyKey(key: string): Promise<StoredProductDraftRecord | null> {
    const draftId = this.idempotencyIndex.get(key);
    if (!draftId) return null;
    return this.drafts.get(draftId) ?? null;
  }

  async createDraftAndReview(
    draft: ProductDraftDto,
    review: ReviewItemDto,
    idempotencyKey: string | null,
    requestHash: string | null,
  ): Promise<void> {
    this.drafts.set(draft.id, { draft, idempotencyKey, requestHash });
    if (idempotencyKey) {
      this.idempotencyIndex.set(idempotencyKey, draft.id);
    }
    this.reviews.set(review.reviewId, review);
    this.decisions.set(review.reviewId, []);
  }

  async getDraftById(id: string): Promise<ProductDraftDto | null> {
    return this.drafts.get(id)?.draft ?? null;
  }

  async listDrafts(filter: ListDraftsFilter): Promise<PaginatedResult<ProductDraftDto>> {
    let rows = [...this.drafts.values()].map((r) => r.draft);
    if (filter.offerId) {
      rows = rows.filter((d) => d.offerId === filter.offerId);
    }
    if (filter.status) {
      rows = rows.filter((d) => d.reviewStatus === filter.status);
    }
    rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return {
      total: rows.length,
      items: rows.slice(filter.offset, filter.offset + filter.limit),
    };
  }

  async updateDraftAndResetReview(draft: ProductDraftDto, review: ReviewItemDto): Promise<void> {
    const existing = this.drafts.get(draft.id);
    this.drafts.set(draft.id, {
      draft,
      idempotencyKey: existing?.idempotencyKey ?? null,
      requestHash: existing?.requestHash ?? null,
    });
    this.reviews.set(review.reviewId, review);
  }

  async listReviews(filter: ListReviewsFilter): Promise<PaginatedResult<ReviewItemDto>> {
    let rows = [...this.reviews.values()];
    if (filter.status) {
      rows = rows.filter((r) => r.status === filter.status);
    }
    if (filter.eligibility) {
      rows = rows.filter((r) => r.publishingEligibility === filter.eligibility);
    }
    // Risk-first triage ordering: triagePriority ASC, submittedAt ASC
    rows.sort((a, b) => {
      if (a.triagePriority !== b.triagePriority) {
        return a.triagePriority - b.triagePriority;
      }
      return a.submittedAt.localeCompare(b.submittedAt);
    });
    return {
      total: rows.length,
      items: rows.slice(filter.offset, filter.offset + filter.limit),
    };
  }

  async getReviewById(reviewId: string): Promise<ReviewItemDto | null> {
    return this.reviews.get(reviewId) ?? null;
  }

  async getReviewDetail(reviewId: string): Promise<ReviewDetailDto | null> {
    const review = this.reviews.get(reviewId);
    if (!review) return null;
    const draft = this.drafts.get(review.draftId)?.draft;
    if (!draft) return null;
    const decisionList = [...(this.decisions.get(reviewId) ?? [])].sort((a, b) =>
      b.decidedAt.localeCompare(a.decidedAt),
    );
    return { review, draft, decisions: decisionList };
  }

  async listAllDecisions(): Promise<ReviewDecisionDto[]> {
    const all: ReviewDecisionDto[] = [];
    for (const list of this.decisions.values()) {
      all.push(...list);
    }
    return all;
  }

  async recordDecision(
    review: ReviewItemDto,
    draft: ProductDraftDto,
    decision: ReviewDecisionDto,
  ): Promise<void> {
    const existing = this.drafts.get(draft.id);
    this.drafts.set(draft.id, {
      draft,
      idempotencyKey: existing?.idempotencyKey ?? null,
      requestHash: existing?.requestHash ?? null,
    });
    this.reviews.set(review.reviewId, review);
    const list = this.decisions.get(review.reviewId) ?? [];
    list.unshift(decision);
    this.decisions.set(review.reviewId, list);
  }
}

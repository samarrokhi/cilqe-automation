import type {
  ProductDraftDto,
  PublishingEligibility,
  ReviewDecisionDto,
  ReviewDetailDto,
  ReviewItemDto,
  ReviewStatus,
} from '@cilqe/generated-types';

export interface HasherPort {
  sha256Hex(input: string): string;
}

export interface IdGeneratorPort {
  nextId(prefix: string): string;
}

export interface ClockPort {
  nowIso(): string;
}

export interface StoredProductDraftRecord {
  readonly draft: ProductDraftDto;
  readonly idempotencyKey: string | null;
  readonly requestHash: string | null;
}

export interface ListDraftsFilter {
  readonly offerId?: string | undefined;
  readonly status?: ReviewStatus | undefined;
  readonly limit: number;
  readonly offset: number;
}

export interface ListReviewsFilter {
  readonly status?: ReviewStatus | undefined;
  readonly eligibility?: PublishingEligibility | undefined;
  readonly limit: number;
  readonly offset: number;
}

export interface PaginatedResult<T> {
  readonly items: T[];
  readonly total: number;
}

export interface StagingHitlRepository {
  findDraftByIdempotencyKey(key: string): Promise<StoredProductDraftRecord | null>;
  createDraftAndReview(
    draft: ProductDraftDto,
    review: ReviewItemDto,
    idempotencyKey: string | null,
    requestHash: string | null,
  ): Promise<void>;
  getDraftById(id: string): Promise<ProductDraftDto | null>;
  listDrafts(filter: ListDraftsFilter): Promise<PaginatedResult<ProductDraftDto>>;
  updateDraftAndResetReview(draft: ProductDraftDto, review: ReviewItemDto): Promise<void>;
  listReviews(filter: ListReviewsFilter): Promise<PaginatedResult<ReviewItemDto>>;
  getReviewById(reviewId: string): Promise<ReviewItemDto | null>;
  getReviewDetail(reviewId: string): Promise<ReviewDetailDto | null>;
  listAllDecisions(): Promise<ReviewDecisionDto[]>;
  recordDecision(
    review: ReviewItemDto,
    draft: ProductDraftDto,
    decision: ReviewDecisionDto,
  ): Promise<void>;
}

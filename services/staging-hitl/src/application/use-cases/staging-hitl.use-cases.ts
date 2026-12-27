import type {
  CreateProductDraftRequest,
  EditAndApproveReviewRequest,
  PaginatedProductDraftsResponseDto,
  PaginatedReviewsResponseDto,
  ProductDraftDto,
  ReviewDecisionDto,
  ReviewDetailDto,
  ReviewItemDto,
  ReviewMetricsSummaryDto,
  SubmitReviewDecisionRequest,
  UpdateProductDraftRequest,
} from '@cilqe/generated-types';
import {
  canonicalizeJson,
  computeReviewMetrics,
  computeSeoWarnings,
  computeTriagePriority,
  mapDecisionToReviewStatus,
  validateReasonCodes,
  type DomainResult,
} from '../../domain/entities/product-draft.js';
import type {
  ClockPort,
  HasherPort,
  IdGeneratorPort,
  ListDraftsFilter,
  ListReviewsFilter,
  StagingHitlRepository,
} from '../../domain/ports/staging-hitl.repository.js';

export interface StagingHitlUseCaseDeps {
  readonly repository: StagingHitlRepository;
  readonly hasher: HasherPort;
  readonly idGen: IdGeneratorPort;
  readonly clock: ClockPort;
}

export interface ActorContext {
  readonly actorId: string;
  readonly roles: readonly string[];
}

function buildContentHashPayload(draft: {
  offerId: string;
  productTemplateId: string | null;
  title: string;
  listingCopy: ProductDraftDto['listingCopy'];
  country: string;
  currency: string;
  familyName: string | null;
  brand: string | null;
  variants: ProductDraftDto['variants'];
  pricing: ProductDraftDto['pricing'];
  marginSummary: ProductDraftDto['marginSummary'];
  creativeBinding: ProductDraftDto['creativeBinding'];
  publishingEligibility: ProductDraftDto['publishingEligibility'];
  unverifiedPrintSpecWarnings: string[];
  skuPrefix: string;
}): string {
  return canonicalizeJson(draft);
}

export class CreateProductDraftUseCase {
  constructor(private readonly deps: StagingHitlUseCaseDeps) {}

  async execute(
    input: CreateProductDraftRequest,
    actor: ActorContext,
    idempotencyKey: string | null,
  ): Promise<DomainResult<{ draft: ProductDraftDto; replayed: boolean }>> {
    const requestHash = this.deps.hasher.sha256Hex(canonicalizeJson(input));

    if (idempotencyKey) {
      const existing = await this.deps.repository.findDraftByIdempotencyKey(idempotencyKey);
      if (existing) {
        if (existing.requestHash !== requestHash) {
          return {
            ok: false,
            error: {
              code: 'IDEMPOTENCY_KEY_CONFLICT',
              message: `Idempotency-Key '${idempotencyKey}' was already used with a different request payload.`,
            },
          };
        }
        return { ok: true, value: { draft: existing.draft, replayed: true } };
      }
    }

    const now = this.deps.clock.nowIso();
    const draftId = this.deps.idGen.nextId('drf');
    const reviewId = this.deps.idGen.nextId('rev');
    const unverifiedWarnings = input.unverifiedPrintSpecWarnings ?? [];
    const productTemplateId = input.productTemplateId ?? null;
    const familyName = input.familyName ?? null;
    const brand = input.brand ?? null;

    const contentHash = this.deps.hasher.sha256Hex(
      buildContentHashPayload({
        offerId: input.offerId,
        productTemplateId,
        title: input.title,
        listingCopy: input.listingCopy,
        country: input.country,
        currency: input.currency,
        familyName,
        brand,
        variants: input.variants,
        pricing: input.pricing,
        marginSummary: input.marginSummary,
        creativeBinding: input.creativeBinding,
        publishingEligibility: input.publishingEligibility,
        unverifiedPrintSpecWarnings: unverifiedWarnings,
        skuPrefix: input.skuPrefix,
      }),
    );

    const draft: ProductDraftDto = {
      id: draftId,
      offerId: input.offerId,
      productTemplateId,
      version: 1,
      contentHash,
      reviewId,
      reviewStatus: 'PENDING_REVIEW',
      title: input.title,
      listingCopy: input.listingCopy,
      country: input.country,
      currency: input.currency,
      familyName,
      brand,
      variants: input.variants,
      pricing: input.pricing,
      marginSummary: input.marginSummary,
      creativeBinding: input.creativeBinding,
      publishingEligibility: input.publishingEligibility,
      unverifiedPrintSpecWarnings: unverifiedWarnings,
      skuPrefix: input.skuPrefix,
      seoWarnings: computeSeoWarnings(input.listingCopy),
      createdBy: actor.actorId,
      createdAt: now,
      updatedAt: now,
    };

    const review: ReviewItemDto = {
      reviewId,
      draftId,
      offerId: input.offerId,
      title: input.title,
      currentVersion: 1,
      currentContentHash: contentHash,
      status: 'PENDING_REVIEW',
      triagePriority: computeTriagePriority(
        input.publishingEligibility,
        input.marginSummary.minMarginBps,
      ),
      publishingEligibility: input.publishingEligibility,
      minMarginBps: input.marginSummary.minMarginBps,
      submittedBy: actor.actorId,
      submittedAt: now,
      updatedAt: now,
    };

    await this.deps.repository.createDraftAndReview(draft, review, idempotencyKey, requestHash);
    return { ok: true, value: { draft, replayed: false } };
  }
}

export class ListProductDraftsUseCase {
  constructor(private readonly repository: StagingHitlRepository) {}

  async execute(filter: ListDraftsFilter): Promise<PaginatedProductDraftsResponseDto> {
    const result = await this.repository.listDrafts(filter);
    return {
      items: result.items,
      total: result.total,
      limit: filter.limit,
      offset: filter.offset,
      hasMore: filter.offset + result.items.length < result.total,
    };
  }
}

export class GetProductDraftUseCase {
  constructor(private readonly repository: StagingHitlRepository) {}

  async execute(id: string): Promise<DomainResult<ProductDraftDto>> {
    const draft = await this.repository.getDraftById(id);
    if (!draft) {
      return {
        ok: false,
        error: { code: 'DRAFT_NOT_FOUND', message: `ProductDraft '${id}' was not found.` },
      };
    }
    return { ok: true, value: draft };
  }
}

export class UpdateProductDraftUseCase {
  constructor(private readonly deps: StagingHitlUseCaseDeps) {}

  async execute(id: string, input: UpdateProductDraftRequest): Promise<DomainResult<ProductDraftDto>> {
    const existing = await this.deps.repository.getDraftById(id);
    if (!existing) {
      return {
        ok: false,
        error: { code: 'DRAFT_NOT_FOUND', message: `ProductDraft '${id}' was not found.` },
      };
    }
    const existingReview = await this.deps.repository.getReviewById(existing.reviewId);
    if (!existingReview) {
      return {
        ok: false,
        error: {
          code: 'REVIEW_NOT_FOUND',
          message: `ReviewItem '${existing.reviewId}' was not found.`,
        },
      };
    }

    const now = this.deps.clock.nowIso();
    const nextVersion = existing.version + 1;
    const nextTitle = input.title ?? existing.title;
    const nextCopy = input.listingCopy ?? existing.listingCopy;
    const nextSkuPrefix = input.skuPrefix ?? existing.skuPrefix;

    const nextHash = this.deps.hasher.sha256Hex(
      buildContentHashPayload({
        offerId: existing.offerId,
        productTemplateId: existing.productTemplateId ?? null,
        title: nextTitle,
        listingCopy: nextCopy,
        country: existing.country,
        currency: existing.currency,
        familyName: existing.familyName ?? null,
        brand: existing.brand ?? null,
        variants: existing.variants,
        pricing: existing.pricing,
        marginSummary: existing.marginSummary,
        creativeBinding: existing.creativeBinding,
        publishingEligibility: existing.publishingEligibility,
        unverifiedPrintSpecWarnings: existing.unverifiedPrintSpecWarnings,
        skuPrefix: nextSkuPrefix,
      }),
    );

    const updatedDraft: ProductDraftDto = {
      ...existing,
      title: nextTitle,
      listingCopy: nextCopy,
      skuPrefix: nextSkuPrefix,
      version: nextVersion,
      contentHash: nextHash,
      reviewStatus: 'PENDING_REVIEW',
      seoWarnings: computeSeoWarnings(nextCopy),
      updatedAt: now,
    };

    const updatedReview: ReviewItemDto = {
      ...existingReview,
      title: nextTitle,
      currentVersion: nextVersion,
      currentContentHash: nextHash,
      status: 'PENDING_REVIEW',
      updatedAt: now,
    };

    await this.deps.repository.updateDraftAndResetReview(updatedDraft, updatedReview);
    return { ok: true, value: updatedDraft };
  }
}

export class ListReviewsUseCase {
  constructor(private readonly repository: StagingHitlRepository) {}

  async execute(filter: ListReviewsFilter): Promise<PaginatedReviewsResponseDto> {
    const result = await this.repository.listReviews(filter);
    return {
      items: result.items,
      total: result.total,
      limit: filter.limit,
      offset: filter.offset,
      hasMore: filter.offset + result.items.length < result.total,
    };
  }
}

export class GetReviewDetailUseCase {
  constructor(private readonly repository: StagingHitlRepository) {}

  async execute(reviewId: string): Promise<DomainResult<ReviewDetailDto>> {
    const detail = await this.repository.getReviewDetail(reviewId);
    if (!detail) {
      return {
        ok: false,
        error: { code: 'REVIEW_NOT_FOUND', message: `ReviewItem '${reviewId}' was not found.` },
      };
    }
    return { ok: true, value: detail };
  }
}

export class GetReviewMetricsUseCase {
  constructor(private readonly repository: StagingHitlRepository) {}

  async execute(): Promise<ReviewMetricsSummaryDto> {
    const decisions = await this.repository.listAllDecisions();
    return computeReviewMetrics(decisions);
  }
}

export class SubmitReviewDecisionUseCase {
  constructor(private readonly deps: StagingHitlUseCaseDeps) {}

  async execute(
    reviewId: string,
    input: SubmitReviewDecisionRequest,
    actor: ActorContext,
  ): Promise<DomainResult<ReviewDetailDto>> {
    const detail = await this.deps.repository.getReviewDetail(reviewId);
    if (!detail) {
      return {
        ok: false,
        error: { code: 'REVIEW_NOT_FOUND', message: `ReviewItem '${reviewId}' was not found.` },
      };
    }

    if (
      detail.review.currentVersion !== input.expectedVersion ||
      detail.review.currentContentHash !== input.expectedContentHash
    ) {
      return {
        ok: false,
        error: {
          code: 'STALE_REVIEW_VERSION',
          message: `ReviewItem '${reviewId}' is at version ${detail.review.currentVersion} (${detail.review.currentContentHash.slice(0, 8)}...), expected version ${input.expectedVersion} (${input.expectedContentHash.slice(0, 8)}...).`,
        },
      };
    }

    const reasonCheck = validateReasonCodes(input.decision, input.reasonCodes);
    if (!reasonCheck.ok) {
      return reasonCheck;
    }

    const now = this.deps.clock.nowIso();
    const nextStatus = mapDecisionToReviewStatus(input.decision);

    const decision: ReviewDecisionDto = {
      id: this.deps.idGen.nextId('dec'),
      reviewId,
      version: detail.review.currentVersion,
      contentHash: detail.review.currentContentHash,
      decision: input.decision,
      source: 'DASHBOARD',
      reasonCodes: reasonCheck.value,
      notes: input.notes ?? null,
      reviewerId: actor.actorId,
      reviewerRoles: [...actor.roles],
      dwellMs: input.dwellMs ?? null,
      decidedAt: now,
    };

    const updatedReview: ReviewItemDto = {
      ...detail.review,
      status: nextStatus,
      updatedAt: now,
    };
    const updatedDraft: ProductDraftDto = {
      ...detail.draft,
      reviewStatus: nextStatus,
      updatedAt: now,
    };

    await this.deps.repository.recordDecision(updatedReview, updatedDraft, decision);
    return {
      ok: true,
      value: {
        review: updatedReview,
        draft: updatedDraft,
        decisions: [decision, ...detail.decisions],
      },
    };
  }
}

export class EditAndApproveReviewUseCase {
  constructor(private readonly deps: StagingHitlUseCaseDeps) {}

  async execute(
    reviewId: string,
    input: EditAndApproveReviewRequest,
    actor: ActorContext,
  ): Promise<DomainResult<ReviewDetailDto>> {
    const detail = await this.deps.repository.getReviewDetail(reviewId);
    if (!detail) {
      return {
        ok: false,
        error: { code: 'REVIEW_NOT_FOUND', message: `ReviewItem '${reviewId}' was not found.` },
      };
    }

    if (
      detail.review.currentVersion !== input.expectedVersion ||
      detail.review.currentContentHash !== input.expectedContentHash
    ) {
      return {
        ok: false,
        error: {
          code: 'STALE_REVIEW_VERSION',
          message: `ReviewItem '${reviewId}' is at version ${detail.review.currentVersion}, expected version ${input.expectedVersion}.`,
        },
      };
    }

    const now = this.deps.clock.nowIso();
    const nextVersion = detail.draft.version + 1;
    const nextTitle = input.title ?? detail.draft.title;
    const nextSkuPrefix = input.skuPrefix ?? detail.draft.skuPrefix;

    const nextHash = this.deps.hasher.sha256Hex(
      buildContentHashPayload({
        offerId: detail.draft.offerId,
        productTemplateId: detail.draft.productTemplateId ?? null,
        title: nextTitle,
        listingCopy: input.listingCopy,
        country: detail.draft.country,
        currency: detail.draft.currency,
        familyName: detail.draft.familyName ?? null,
        brand: detail.draft.brand ?? null,
        variants: detail.draft.variants,
        pricing: detail.draft.pricing,
        marginSummary: detail.draft.marginSummary,
        creativeBinding: detail.draft.creativeBinding,
        publishingEligibility: detail.draft.publishingEligibility,
        unverifiedPrintSpecWarnings: detail.draft.unverifiedPrintSpecWarnings,
        skuPrefix: nextSkuPrefix,
      }),
    );

    const updatedDraft: ProductDraftDto = {
      ...detail.draft,
      title: nextTitle,
      listingCopy: input.listingCopy,
      skuPrefix: nextSkuPrefix,
      version: nextVersion,
      contentHash: nextHash,
      reviewStatus: 'APPROVED',
      seoWarnings: computeSeoWarnings(input.listingCopy),
      updatedAt: now,
    };

    const updatedReview: ReviewItemDto = {
      ...detail.review,
      title: nextTitle,
      currentVersion: nextVersion,
      currentContentHash: nextHash,
      status: 'APPROVED',
      updatedAt: now,
    };

    const decision: ReviewDecisionDto = {
      id: this.deps.idGen.nextId('dec'),
      reviewId,
      version: nextVersion,
      contentHash: nextHash,
      decision: 'APPROVE',
      source: 'DASHBOARD',
      reasonCodes: [],
      notes: input.notes ?? null,
      reviewerId: actor.actorId,
      reviewerRoles: [...actor.roles],
      dwellMs: input.dwellMs ?? null,
      decidedAt: now,
    };

    await this.deps.repository.recordDecision(updatedReview, updatedDraft, decision);
    return {
      ok: true,
      value: {
        review: updatedReview,
        draft: updatedDraft,
        decisions: [decision, ...detail.decisions],
      },
    };
  }
}

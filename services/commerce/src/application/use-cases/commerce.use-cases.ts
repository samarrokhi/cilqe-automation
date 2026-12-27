import type {
  PaginatedPublishReceiptsResponseDto,
  ProviderMode,
  PublishJobDto,
  PublishReceiptDto,
  PublishToShopifyRequest,
  ShopifyVariantBindingDto,
  ShopifyVariantBindingsResponseDto,
} from '@cilqe/generated-types';
import {
  buildPublishIdempotencyKey,
  buildVariantSku,
  canonicalizeJson,
  evaluatePublishGates,
  type DomainResult,
} from '../../domain/entities/publish-policy.js';
import type {
  ClockPort,
  CommerceRepository,
  HasherPort,
  IdGeneratorPort,
  ListBindingsFilter,
  ListReceiptsFilter,
  PreparedVariantInput,
  ShopifyPublisherPort,
} from '../../domain/ports/commerce.ports.js';

export interface CommerceRuntimeConfig {
  readonly providerMode: ProviderMode;
  readonly dryRunPublish: boolean;
}

export interface PublishToShopifyUseCaseDeps {
  readonly repository: CommerceRepository;
  readonly publisher: ShopifyPublisherPort;
  readonly hasher: HasherPort;
  readonly idGen: IdGeneratorPort;
  readonly clock: ClockPort;
  readonly config: CommerceRuntimeConfig;
}

export interface ActorContext {
  readonly actorId: string;
  readonly roles: readonly string[];
}

export class PublishToShopifyUseCase {
  constructor(private readonly deps: PublishToShopifyUseCaseDeps) {}

  async execute(
    input: PublishToShopifyRequest,
    actor: ActorContext,
    explicitIdempotencyKey: string | null,
  ): Promise<DomainResult<{ job: PublishJobDto; replayed: boolean }>> {
    const requestedStatus = input.targetStatus ?? 'DRAFT';
    const idempotencyKey =
      explicitIdempotencyKey?.trim() ||
      buildPublishIdempotencyKey(input.draft.offerId, input.draft.version);
    const requestHash = this.deps.hasher.sha256Hex(
      canonicalizeJson({
        draftId: input.draft.id,
        contentHash: input.draft.contentHash,
        reviewId: input.approvedDecision.reviewId,
        reviewVersion: input.approvedDecision.version,
        targetStatus: requestedStatus,
      }),
    );

    const existing = await this.deps.repository.findJobByIdempotencyKey('shopify', idempotencyKey);
    if (existing) {
      if (existing.requestHash !== requestHash) {
        return {
          ok: false,
          error: {
            code: 'IDEMPOTENCY_KEY_CONFLICT',
            message: `Idempotency-Key '${idempotencyKey}' was already used with a different publish payload.`,
          },
        };
      }
      return { ok: true, value: { job: existing.job, replayed: true } };
    }

    const gateCheck = evaluatePublishGates({
      draft: input.draft,
      approvedDecision: input.approvedDecision,
      requestedStatus,
      providerMode: this.deps.config.providerMode,
      dryRun: this.deps.config.dryRunPublish,
      actorRoles: actor.roles,
    });
    if (!gateCheck.ok) {
      return gateCheck;
    }

    const { effectiveStatus, effectiveDryRun } = gateCheck.value;
    const now = this.deps.clock.nowIso();
    const jobId = this.deps.idGen.nextId('pub');
    const workflowId = `shopify-publish-${input.draft.offerId}-v${input.draft.version}-${jobId}`;

    const job: PublishJobDto = {
      jobId,
      workflowId,
      provider: 'shopify',
      idempotencyKey,
      offerId: input.draft.offerId,
      productDraftId: input.draft.id,
      reviewId: input.draft.reviewId,
      reviewVersion: input.draft.version,
      contentHash: input.draft.contentHash,
      targetStatus: effectiveStatus,
      providerMode: this.deps.config.providerMode,
      dryRun: effectiveDryRun,
      status: 'RUNNING',
      receiptId: null,
      errorCode: null,
      errorMessage: null,
      requestedBy: actor.actorId,
      createdAt: now,
      updatedAt: now,
    };

    await this.deps.repository.saveJob(job, requestHash);

    const marginByUid = new Map(
      input.draft.marginSummary.variants.map((v) => [v.externalProductUid, v.retailPriceCents]),
    );
    const placementsJson = JSON.stringify(input.draft.creativeBinding.placements);
    const primaryArtworkHash =
      input.draft.creativeBinding.placements[0]?.artworkContentHash ?? 'unknown';

    const preparedVariants: PreparedVariantInput[] = input.draft.variants.map((variant) => {
      const uidHash = this.deps.hasher.sha256Hex(variant.externalProductUid);
      const sku = buildVariantSku(input.draft.skuPrefix, variant, uidHash.slice(0, 6));
      const retailPriceCents =
        marginByUid.get(variant.externalProductUid) ??
        input.draft.pricing.variantRetailPrices?.[variant.externalProductUid] ??
        input.draft.pricing.uniformRetailPriceCents ??
        0;
      return {
        externalProductUid: variant.externalProductUid,
        sku,
        title: variant.title,
        retailPriceCents,
        colorName:
          variant.options.Color ??
          variant.options.color ??
          variant.options.GarmentColor ??
          'Default',
        sizeName: variant.options.Size ?? variant.options.size ?? 'One Size',
        colorHex: variant.colorHex ?? null,
        placementsJson,
        artworkContentHash: primaryArtworkHash,
      };
    });

    const published = await this.deps.publisher.publishProduct({
      draft: input.draft,
      targetStatus: effectiveStatus,
      providerMode: this.deps.config.providerMode,
      dryRun: effectiveDryRun,
      idempotencyKey,
      variants: preparedVariants,
      mockupDataUrls: input.mockupDataUrls,
    });

    const finishedAt = this.deps.clock.nowIso();
    if (!published.ok) {
      const failedJob: PublishJobDto = {
        ...job,
        status: 'FAILED',
        errorCode: published.error.code,
        errorMessage: published.error.message,
        updatedAt: finishedAt,
      };
      await this.deps.repository.saveJob(failedJob, requestHash);
      return published;
    }

    const res = published.value;
    const receiptId = this.deps.idGen.nextId('rcp');
    const receipt: PublishReceiptDto = {
      id: receiptId,
      jobId,
      provider: 'shopify',
      providerMode: this.deps.config.providerMode,
      dryRun: effectiveDryRun,
      shopifyStoreDomain: res.shopifyStoreDomain,
      shopifyProductId: res.shopifyProductId,
      shopifyAdminUrl: res.shopifyAdminUrl,
      handle: res.handle,
      status: res.status,
      targetStatus: effectiveStatus,
      offerId: input.draft.offerId,
      productDraftId: input.draft.id,
      reviewId: input.draft.reviewId,
      reviewVersion: input.draft.version,
      contentHash: input.draft.contentHash,
      idempotencyKey,
      uploadedMediaCount: res.uploadedMediaCount,
      variantCount: res.variants.length,
      publishedBy: actor.actorId,
      publishedAt: finishedAt,
    };

    const bindings: ShopifyVariantBindingDto[] = res.variants.map((v) => ({
      id: this.deps.idGen.nextId('svb'),
      shopifyStoreDomain: res.shopifyStoreDomain,
      shopifyProductId: res.shopifyProductId,
      shopifyVariantId: v.shopifyVariantId,
      sku: v.sku,
      offerId: input.draft.offerId,
      productDraftId: input.draft.id,
      externalProductUid: v.externalProductUid,
      placementsJson,
      artworkContentHash: primaryArtworkHash,
      createdAt: finishedAt,
      updatedAt: finishedAt,
    }));

    const completedJob: PublishJobDto = {
      ...job,
      status: 'COMPLETED',
      receiptId,
      updatedAt: finishedAt,
    };

    await this.deps.repository.saveReceiptAndBindings(completedJob, receipt, bindings);
    return { ok: true, value: { job: completedJob, replayed: false } };
  }
}

export class GetPublishJobUseCase {
  constructor(private readonly repository: CommerceRepository) {}

  async execute(jobId: string): Promise<DomainResult<PublishJobDto>> {
    const job = await this.repository.getJobById(jobId);
    if (!job) {
      return {
        ok: false,
        error: { code: 'PUBLISH_JOB_NOT_FOUND', message: `PublishJob '${jobId}' was not found.` },
      };
    }
    return { ok: true, value: job };
  }
}

export class ListPublishReceiptsUseCase {
  constructor(private readonly repository: CommerceRepository) {}

  async execute(filter: ListReceiptsFilter): Promise<PaginatedPublishReceiptsResponseDto> {
    const result = await this.repository.listReceipts(filter);
    return {
      items: result.items,
      total: result.total,
      limit: filter.limit,
      offset: filter.offset,
      hasMore: filter.offset + result.items.length < result.total,
    };
  }
}

export class GetPublishReceiptUseCase {
  constructor(private readonly repository: CommerceRepository) {}

  async execute(id: string): Promise<DomainResult<PublishReceiptDto>> {
    const receipt = await this.repository.getReceiptById(id);
    if (!receipt) {
      return {
        ok: false,
        error: {
          code: 'PUBLISH_RECEIPT_NOT_FOUND',
          message: `PublishReceipt '${id}' was not found.`,
        },
      };
    }
    return { ok: true, value: receipt };
  }
}

export class ListShopifyVariantBindingsUseCase {
  constructor(private readonly repository: CommerceRepository) {}

  async execute(filter: ListBindingsFilter): Promise<ShopifyVariantBindingsResponseDto> {
    const items = await this.repository.listBindings(filter);
    return { items };
  }
}

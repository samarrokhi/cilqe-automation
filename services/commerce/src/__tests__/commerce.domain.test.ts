import type {
  ProductDraftDto,
  ReviewDecisionDto,
} from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import {
  buildPublishIdempotencyKey,
  buildVariantSku,
  evaluatePublishGates,
} from '../domain/entities/publish-policy.js';

export function makeApprovedDraftFixture(
  overrides: Partial<ProductDraftDto> = {},
): { draft: ProductDraftDto; decision: ReviewDecisionDto } {
  const contentHash = 'a'.repeat(64);
  const draft: ProductDraftDto = {
    id: 'drf_001',
    offerId: 'off_001',
    productTemplateId: 'tpl_001',
    version: 2,
    contentHash,
    reviewId: 'rev_001',
    reviewStatus: 'APPROVED',
    title: 'Heavyweight Organic Graphic Tee',
    listingCopy: {
      seoTitle: 'Heavyweight Organic Cotton Graphic Tee | Cilqe Studio',
      metaDescription:
        'Premium heavyweight organic cotton tee printed at 300+ DPI on demand. Soft hand-feel with accurate sizing guide included, crafted locally.',
      handle: 'heavyweight-organic-graphic-tee',
      descriptionHtml: '<p>Built to last.</p>',
      bulletHighlights: ['100% organic cotton'],
      fitSummary: 'Relaxed fit',
      careInstructions: ['Wash cold inside out'],
      tags: ['apparel', 'tee'],
      collections: ['new-arrivals'],
      productType: 'T-Shirt',
      vendor: 'Cilqe',
      sizeGuide: {
        unit: 'cm',
        columns: ['M', 'L'],
        rows: [{ label: 'Chest Width', values: { M: '51', L: '54' } }],
      },
    },
    country: 'US',
    currency: 'USD',
    familyName: 'Classic Tee',
    brand: 'Cilqe',
    variants: [
      {
        externalProductUid: 'gelato_tee_black_m',
        title: 'Black / M',
        options: { Color: 'Black', Size: 'M' },
        colorHex: '#111111',
        weightGrams: 180,
        dimensions: [],
        supportedCountries: ['US'],
        notSupportedCountries: [],
        unitCostCents: 1050,
        currency: 'USD',
        priceFetchedAt: '2026-12-21T00:00:00.000Z',
      },
    ],
    pricing: {
      strategy: 'UNIFORM',
      uniformRetailPriceCents: 3200,
      variantRetailPrices: {},
      estimatedShippingCents: 500,
      channelFeeBps: 290,
      fixedChannelFeeCents: 30,
      targetMinMarginBps: 3500,
    },
    marginSummary: {
      currency: 'USD',
      targetMinMarginBps: 3500,
      minMarginBps: 4771,
      maxMarginBps: 4771,
      minNetProfitCents: 1527,
      maxNetProfitCents: 1527,
      allVariantsMeetFloor: true,
      variants: [
        {
          externalProductUid: 'gelato_tee_black_m',
          retailPriceCents: 3200,
          unitCostCents: 1050,
          estimatedShippingCents: 500,
          channelFeeCents: 123,
          netProfitCents: 1527,
          grossMarginBps: 4771,
          meetsFloor: true,
        },
      ],
    },
    creativeBinding: {
      placements: [
        {
          placement: 'default',
          printProfileId: 't-shirt-front',
          artworkPackageId: 'art_001',
          artworkContentHash: 'b'.repeat(64),
          xOffsetPx: 0,
          yOffsetPx: 0,
          scale: 1,
        },
      ],
      mockupAssetIds: ['mck_001'],
      primaryMockupAssetId: 'mck_001',
    },
    publishingEligibility: 'LIVE_READY',
    unverifiedPrintSpecWarnings: [],
    skuPrefix: 'CLQ-TEE',
    seoWarnings: [],
    createdBy: 'op-1',
    createdAt: '2026-12-21T00:00:00.000Z',
    updatedAt: '2026-12-21T00:00:00.000Z',
    ...overrides,
  };

  const decision: ReviewDecisionDto = {
    id: 'dec_001',
    reviewId: draft.reviewId,
    version: draft.version,
    contentHash: draft.contentHash,
    decision: 'APPROVE',
    source: 'DASHBOARD',
    reasonCodes: [],
    notes: null,
    reviewerId: 'op-1',
    reviewerRoles: ['operator'],
    dwellMs: 15000,
    decidedAt: '2026-12-21T00:05:00.000Z',
  };

  return { draft, decision };
}

describe('commerce publish policy domain rules', () => {
  it('builds deterministic SKU and provider-namespaced idempotency key', () => {
    const { draft } = makeApprovedDraftFixture();
    expect(buildVariantSku('clq tee', draft.variants[0], 'abc12345')).toBe(
      'CLQ-TEE-BLACK-M-ABC123',
    );
    expect(buildPublishIdempotencyKey('off_001', 2)).toBe(
      'cilqe:shopify:publish-offer:off_001:v2',
    );
  });

  it('rejects unapproved, mismatched hash, below-floor margin, and BLOCKED drafts', () => {
    const { draft, decision } = makeApprovedDraftFixture();

    expect(
      evaluatePublishGates({
        draft,
        approvedDecision: { ...decision, decision: 'REJECT' },
        requestedStatus: 'DRAFT',
        providerMode: 'mock',
        dryRun: true,
        actorRoles: ['operator'],
      }).ok,
    ).toBe(false);

    const mismatch = evaluatePublishGates({
      draft,
      approvedDecision: { ...decision, contentHash: 'c'.repeat(64) },
      requestedStatus: 'DRAFT',
      providerMode: 'mock',
      dryRun: true,
      actorRoles: ['operator'],
    });
    expect(mismatch.ok ? '' : mismatch.error.code).toBe('APPROVAL_CONTENT_HASH_MISMATCH');

    const blocked = evaluatePublishGates({
      draft: { ...draft, publishingEligibility: 'BLOCKED' },
      approvedDecision: decision,
      requestedStatus: 'DRAFT',
      providerMode: 'sandbox',
      dryRun: true,
      actorRoles: ['operator'],
    });
    expect(blocked.ok ? '' : blocked.error.code).toBe('UNVERIFIED_STRUCTURAL_PRINT_SPEC');

    const lowMargin = evaluatePublishGates({
      draft: {
        ...draft,
        marginSummary: { ...draft.marginSummary, allVariantsMeetFloor: false },
      },
      approvedDecision: decision,
      requestedStatus: 'DRAFT',
      providerMode: 'sandbox',
      dryRun: true,
      actorRoles: ['operator'],
    });
    expect(lowMargin.ok ? '' : lowMargin.error.code).toBe('MARGIN_BELOW_FLOOR');
  });

  it('enforces DRAFT-first safety across mock, sandbox, and live modes', () => {
    const { draft, decision } = makeApprovedDraftFixture();

    const mockPlan = evaluatePublishGates({
      draft,
      approvedDecision: decision,
      requestedStatus: 'ACTIVE',
      providerMode: 'mock',
      dryRun: false,
      actorRoles: ['admin'],
    });
    expect(mockPlan).toEqual({
      ok: true,
      value: { effectiveStatus: 'DRAFT', effectiveDryRun: true },
    });

    const sampleOnlySandbox = evaluatePublishGates({
      draft: { ...draft, publishingEligibility: 'SAMPLE_ONLY' },
      approvedDecision: decision,
      requestedStatus: 'ACTIVE',
      providerMode: 'sandbox',
      dryRun: false,
      actorRoles: ['admin'],
    });
    expect(sampleOnlySandbox).toEqual({
      ok: true,
      value: { effectiveStatus: 'DRAFT', effectiveDryRun: false },
    });

    const liveDryRun = evaluatePublishGates({
      draft,
      approvedDecision: decision,
      requestedStatus: 'DRAFT',
      providerMode: 'live',
      dryRun: true,
      actorRoles: ['admin'],
    });
    expect(liveDryRun.ok ? '' : liveDryRun.error.code).toBe('DRY_RUN_PUBLISH_ENABLED');

    const liveActiveOperator = evaluatePublishGates({
      draft,
      approvedDecision: decision,
      requestedStatus: 'ACTIVE',
      providerMode: 'live',
      dryRun: false,
      actorRoles: ['operator'],
    });
    expect(liveActiveOperator.ok ? '' : liveActiveOperator.error.code).toBe(
      'ADMIN_ROLE_REQUIRED_FOR_LIVE_ACTIVE',
    );
  });
});

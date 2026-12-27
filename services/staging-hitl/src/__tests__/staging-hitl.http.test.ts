import { MOCK_TEST_KEYS, issueMockInternalJwt } from '@cilqe/auth';
import type {
  CreateProductDraftRequest,
  ProductDraftDto,
  ReviewDetailDto,
} from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import { InMemoryStagingHitlRepository } from '../infrastructure/persistence/in-memory-staging-hitl.repository.js';
import { buildServer } from '../interfaces/http/server.js';

function makeDraftRequest(
  overrides: Partial<CreateProductDraftRequest> = {},
): CreateProductDraftRequest {
  return {
    offerId: 'off_001',
    productTemplateId: 'tpl_001',
    title: 'Heavyweight Organic Graphic Tee',
    listingCopy: {
      seoTitle: 'Heavyweight Organic Cotton Graphic Tee | Cilqe Studio',
      metaDescription:
        'Premium heavyweight organic cotton tee printed at 300+ DPI on demand. Soft hand-feel, accurate sizing guide included, crafted locally with zero overproduction.',
      handle: 'heavyweight-organic-graphic-tee',
      descriptionHtml: '<p>Soft organic cotton tee printed on demand.</p>',
      bulletHighlights: ['100% organic cotton', '300+ DPI DTG print'],
      fitSummary: 'Relaxed unisex fit',
      careInstructions: ['Machine wash cold inside out'],
      tags: ['apparel', 'tee'],
      collections: ['new-arrivals'],
      productType: 'T-Shirt',
      vendor: 'Cilqe',
      sizeGuide: {
        unit: 'cm',
        columns: ['S', 'M', 'L'],
        rows: [{ label: 'Chest Width', values: { S: '48', M: '51', L: '54' } }],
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
    ...overrides,
  };
}

async function setup() {
  const repository = new InMemoryStagingHitlRepository();
  const app = buildServer({
    repository,
    auth: { publicKeyPem: MOCK_TEST_KEYS.publicKeyPem, allowMockKey: false },
  });
  const opToken = (await issueMockInternalJwt({ sub: 'op-1', roles: ['operator'] })).token;
  const viewerToken = (await issueMockInternalJwt({ sub: 'vw-1', roles: ['viewer'] })).token;
  return { app, opToken, viewerToken };
}

describe('staging-hitl HTTP API', () => {
  it('supports health check without auth', async () => {
    const { app } = await setup();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', service: 'staging-hitl' });
  });

  it('enforces RBAC: viewer can read but cannot create drafts', async () => {
    const { app, viewerToken } = await setup();
    const createRes = await app.inject({
      method: 'POST',
      url: '/v1/product-drafts',
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: makeDraftRequest(),
    });
    expect(createRes.statusCode).toBe(403);

    const listRes = await app.inject({
      method: 'GET',
      url: '/v1/reviews',
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(listRes.statusCode).toBe(200);
  });

  it('creates draft idempotently and rejects conflicting idempotency payloads', async () => {
    const { app, opToken } = await setup();
    const payload = makeDraftRequest();

    const first = await app.inject({
      method: 'POST',
      url: '/v1/product-drafts',
      headers: { authorization: `Bearer ${opToken}`, 'idempotency-key': 'cilqe:hitl:draft:off_001' },
      payload,
    });
    expect(first.statusCode).toBe(201);
    const created = first.json<ProductDraftDto>();
    expect(created.version).toBe(1);
    expect(created.contentHash).toHaveLength(64);
    expect(created.reviewStatus).toBe('PENDING_REVIEW');

    const replay = await app.inject({
      method: 'POST',
      url: '/v1/product-drafts',
      headers: { authorization: `Bearer ${opToken}`, 'idempotency-key': 'cilqe:hitl:draft:off_001' },
      payload,
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json<ProductDraftDto>().id).toBe(created.id);

    const conflict = await app.inject({
      method: 'POST',
      url: '/v1/product-drafts',
      headers: { authorization: `Bearer ${opToken}`, 'idempotency-key': 'cilqe:hitl:draft:off_001' },
      payload: makeDraftRequest({ title: 'Different Title' }),
    });
    expect(conflict.statusCode).toBe(409);
  });

  it('enforces version-locked decisions, edit invalidates approval, and edit-and-approve atomically bumps version', async () => {
    const { app, opToken } = await setup();

    const createRes = await app.inject({
      method: 'POST',
      url: '/v1/product-drafts',
      headers: { authorization: `Bearer ${opToken}` },
      payload: makeDraftRequest(),
    });
    const draft = createRes.json<ProductDraftDto>();

    // Missing reason codes on REJECT -> 422
    const badReject = await app.inject({
      method: 'POST',
      url: `/v1/reviews/${draft.reviewId}/decisions`,
      headers: { authorization: `Bearer ${opToken}` },
      payload: {
        expectedVersion: 1,
        expectedContentHash: draft.contentHash,
        decision: 'REJECT',
        reasonCodes: [],
      },
    });
    expect(badReject.statusCode).toBe(422);

    // Approve v1
    const approveRes = await app.inject({
      method: 'POST',
      url: `/v1/reviews/${draft.reviewId}/decisions`,
      headers: { authorization: `Bearer ${opToken}` },
      payload: {
        expectedVersion: 1,
        expectedContentHash: draft.contentHash,
        decision: 'APPROVE',
        dwellMs: 14000,
      },
    });
    expect(approveRes.statusCode).toBe(201);
    expect(approveRes.json<ReviewDetailDto>().review.status).toBe('APPROVED');

    // Editing draft increments version and resets approval to PENDING_REVIEW
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/v1/product-drafts/${draft.id}`,
      headers: { authorization: `Bearer ${opToken}` },
      payload: { title: 'Updated Organic Graphic Tee' },
    });
    expect(patchRes.statusCode).toBe(200);
    const draftV2 = patchRes.json<ProductDraftDto>();
    expect(draftV2.version).toBe(2);
    expect(draftV2.contentHash).not.toBe(draft.contentHash);
    expect(draftV2.reviewStatus).toBe('PENDING_REVIEW');

    // Stale v1 decision -> 409
    const staleRes = await app.inject({
      method: 'POST',
      url: `/v1/reviews/${draft.reviewId}/decisions`,
      headers: { authorization: `Bearer ${opToken}` },
      payload: {
        expectedVersion: 1,
        expectedContentHash: draft.contentHash,
        decision: 'APPROVE',
      },
    });
    expect(staleRes.statusCode).toBe(409);

    // Atomic edit-and-approve bumps v2 -> v3 and records APPROVE against v3
    const editApproveRes = await app.inject({
      method: 'POST',
      url: `/v1/reviews/${draft.reviewId}/edit-and-approve`,
      headers: { authorization: `Bearer ${opToken}` },
      payload: {
        expectedVersion: 2,
        expectedContentHash: draftV2.contentHash,
        listingCopy: {
          ...draftV2.listingCopy,
          handle: 'updated-organic-graphic-tee',
        },
        notes: 'Fixed URL handle before approval',
        dwellMs: 18000,
      },
    });
    expect(editApproveRes.statusCode).toBe(200);
    const detail = editApproveRes.json<ReviewDetailDto>();
    expect(detail.review.currentVersion).toBe(3);
    expect(detail.review.status).toBe('APPROVED');
    expect(detail.decisions[0]?.version).toBe(3);
    expect(detail.decisions[0]?.contentHash).toBe(detail.review.currentContentHash);
  });

  it('orders reviews risk-first and exposes metrics', async () => {
    const { app, opToken } = await setup();
    await app.inject({
      method: 'POST',
      url: '/v1/product-drafts',
      headers: { authorization: `Bearer ${opToken}` },
      payload: makeDraftRequest({ offerId: 'off_live', publishingEligibility: 'LIVE_READY' }),
    });
    await app.inject({
      method: 'POST',
      url: '/v1/product-drafts',
      headers: { authorization: `Bearer ${opToken}` },
      payload: makeDraftRequest({ offerId: 'off_blocked', publishingEligibility: 'BLOCKED' }),
    });

    const listRes = await app.inject({
      method: 'GET',
      url: '/v1/reviews',
      headers: { authorization: `Bearer ${opToken}` },
    });
    expect(listRes.statusCode).toBe(200);
    const items = listRes.json().items as Array<{ offerId: string; publishingEligibility: string }>;
    expect(items[0]?.offerId).toBe('off_blocked');
    expect(items[1]?.offerId).toBe('off_live');

    const metricsRes = await app.inject({
      method: 'GET',
      url: '/v1/reviews/metrics',
      headers: { authorization: `Bearer ${opToken}` },
    });
    expect(metricsRes.statusCode).toBe(200);
    expect(metricsRes.json().totalDecisions).toBe(0);
  });
});
